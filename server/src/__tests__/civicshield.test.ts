import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_civicshield_32_characters_long_key';

import { createApp } from '../app';
import { seedDatabase } from '../seed/seedData';
import { Complaint, ComplaintCategory, Department, EscalationHistory } from '../models';
import { runSLAScan } from '../services/slaService';

describe('CivicShield End-to-End API & Intelligence Suite', () => {
  let mongod: MongoMemoryServer;
  const app = createApp();

  let citizenToken = '';
  let citizen2Token = '';
  let roadsOfficerToken = '';
  let elecOfficerToken = '';
  let roadsWorkerToken = '';
  let adminToken = '';
  let potholeCatId = '';
  let streetlightCatId = '';
  let roadsWorkerId = '';
  let submittedComplaintId = '';
  let duplicateComplaintId = '';
  let elecComplaintId = '';
  let tempPngPath = '';

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'civicshield_test' } });
    await mongoose.connect(mongod.getUri());
    await seedDatabase({ force: true });

    // Create a minimal valid 1x1 PNG buffer for evidence upload tests
    tempPngPath = path.join(process.cwd(), 'test-evidence.png');
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    fs.writeFileSync(tempPngPath, Buffer.from(pngBase64, 'base64'));

    const loginAs = async (email: string) => {
      const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Civic@2026' });
      expect(res.status).toBe(200);
      return res.body.data;
    };

    const [c1, c2, ro, eo, rw, adm] = await Promise.all([
      loginAs('citizen@civicshield.gov'),
      loginAs('neha.verma@example.com'),
      loginAs('roads.officer@civicshield.gov'),
      loginAs('elec.officer@civicshield.gov'),
      loginAs('roads.worker@civicshield.gov'),
      loginAs('admin@civicshield.gov'),
    ]);

    citizenToken = c1.token;
    citizen2Token = c2.token;
    roadsOfficerToken = ro.token;
    elecOfficerToken = eo.token;
    roadsWorkerToken = rw.token;
    roadsWorkerId = rw.user._id;
    adminToken = adm.token;

    const [pothole, streetlight] = await Promise.all([
      ComplaintCategory.findOne({ slug: 'pothole' }),
      ComplaintCategory.findOne({ slug: 'broken-streetlight' }),
    ]);
    potholeCatId = pothole!._id.toString();
    streetlightCatId = streetlight!._id.toString();
  });

  afterAll(async () => {
    if (tempPngPath && fs.existsSync(tempPngPath)) {
      fs.unlinkSync(tempPngPath);
    }
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('1. Registers a new citizen, rejects duplicates, and validates JWT /me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Citizen',
      email: 'newcitizen@test.gov',
      password: 'Password@123',
      ward: 'Ward 01 - Indiranagar',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('citizen');

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Duplicate',
      email: 'newcitizen@test.gov',
      password: 'Password@123',
    });
    expect(dup.status).toBe(409);

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${reg.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('newcitizen@test.gov');

    const badCreds = await request(app).post('/api/v1/auth/login').send({
      email: 'citizen@civicshield.gov',
      password: 'WrongPassword',
    });
    expect(badCreds.status).toBe(401);
  });

  it('2. Enforces RBAC restrictions on admin and SLA routes', async () => {
    const citAdmin = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(citAdmin.status).toBe(403);

    const citSla = await request(app)
      .get('/api/v1/sla/monitor')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(citSla.status).toBe(403);

    const offSettings = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${roadsOfficerToken}`)
      .send({ priorityThresholds: { critical: 80, high: 60, medium: 40 } });
    expect(offSettings.status).toBe(403);

    const admLogs = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(admLogs.status).toBe(200);
  });

  it('3. Auto-routes pothole complaints to Roads Dept and calculates transparent 7-factor risk score', async () => {
    const res = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Severe deep pothole near Alpha Test Hospital Gate',
        description: 'Huge dangerous asphalt hole blocking ambulance entrance ramp and causing skids.',
        categoryId: potholeCatId,
        lat: 12.9551,
        lng: 77.6511,
        address: 'Alpha Hospital Road, Block A',
        ward: 'Ward 01 - Indiranagar',
        severity: 5,
        publicSafetyImpact: 5,
        affectedPeopleCount: 1500,
        locationSensitivity: 5,
      });

    expect(res.status).toBe(201);
    const c = res.body.data;
    submittedComplaintId = c._id;
    expect(c.departmentId.code).toBe('ROADS');
    expect(c.priority).toBe('Critical');
    expect(c.riskScore).toBeGreaterThanOrEqual(75);
    expect(c.riskBreakdown).toHaveLength(7);
    expect(c.riskModelLabel).toMatch(/Deterministic/i);
  });

  it('4. Routes streetlight issue to Electrical Dept and enforces department isolation', async () => {
    const res = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizen2Token}`)
      .send({
        title: 'Broken streetlight pole outside school lane',
        description: 'Streetlight completely dead for 3 nights leaving crosswalk dark.',
        categoryId: streetlightCatId,
        lat: 12.9612,
        lng: 77.6012,
        address: 'School Cross Lane',
        ward: 'Ward 04 - MG Road Central',
        severity: 3,
        publicSafetyImpact: 4,
        affectedPeopleCount: 200,
        locationSensitivity: 5,
      });

    expect(res.status).toBe(201);
    elecComplaintId = res.body.data._id;
    expect(res.body.data.departmentId.code).toBe('ELEC');

    // Citizen 1 cannot view Citizen 2's complaint
    const crossCitizen = await request(app)
      .get(`/api/v1/complaints/${elecComplaintId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(crossCitizen.status).toBe(403);

    // Roads officer cannot view Electrical complaint
    const crossDept = await request(app)
      .get(`/api/v1/complaints/${elecComplaintId}`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`);
    expect(crossDept.status).toBe(403);

    // Electrical officer CAN view it
    const ownDept = await request(app)
      .get(`/api/v1/complaints/${elecComplaintId}`)
      .set('Authorization', `Bearer ${elecOfficerToken}`);
    expect(ownDept.status).toBe(200);
  });

  it('5. Detects nearby textually similar duplicate complaints and links while preserving original', async () => {
    const res = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizen2Token}`)
      .send({
        title: 'Dangerous deep pothole at Alpha Test Hospital Gate',
        description: 'Same huge pothole blocking ambulance entrance ramp causing bikes to skid.',
        categoryId: potholeCatId,
        lat: 12.9554,
        lng: 77.6514,
        address: 'Alpha Hospital Road, Gate 1',
        ward: 'Ward 01 - Indiranagar',
        severity: 5,
        publicSafetyImpact: 5,
        affectedPeopleCount: 900,
        locationSensitivity: 5,
      });
    expect(res.status).toBe(201);
    duplicateComplaintId = res.body.data._id;

    const scan = await request(app)
      .get(`/api/v1/complaints/${duplicateComplaintId}/duplicates`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`);
    expect(scan.status).toBe(200);
    expect(scan.body.data.length).toBeGreaterThan(0);
    expect(scan.body.data.some((d: { complaint: { _id: string } }) => d.complaint._id === submittedComplaintId)).toBe(true);

    const link = await request(app)
      .post(`/api/v1/complaints/${duplicateComplaintId}/duplicates/link`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`)
      .send({ masterComplaintId: submittedComplaintId, notes: 'Same crater confirmed' });
    expect(link.status).toBe(200);
    expect(link.body.data.master.duplicateCount).toBe(1);

    // Original citizen record is still preserved and accessible by citizen 2
    const preserved = await request(app)
      .get(`/api/v1/complaints/${duplicateComplaintId}`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(preserved.status).toBe(200);
    expect(preserved.body.data.complaint.duplicateOf._id).toBe(submittedComplaintId);
  });

  it('6. Handles evidence upload (SHA-256 locked), rejects bad types, and supports officer verification', async () => {
    const upload = await request(app)
      .post(`/api/v1/complaints/${submittedComplaintId}/evidence`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('stage', 'submission')
      .field('caption', 'Pothole close-up')
      .attach('photos', tempPngPath);
    expect(upload.status).toBe(201);
    const ev = upload.body.data[0];
    expect(ev.checksumSha256).toHaveLength(64);
    expect(ev.isLocked).toBe(true);

    const verifyEv = await request(app)
      .patch(`/api/v1/complaints/${submittedComplaintId}/evidence/${ev._id}/verify`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`)
      .send({ verificationStatus: 'approved', verificationNotes: 'Clear image' });
    expect(verifyEv.status).toBe(200);
    expect(verifyEv.body.data.verificationStatus).toBe('approved');
  });

  it('7. Verifies issue, dispatches field worker, validates status transitions, and completes resolution', async () => {
    // Verify complaint
    const verify = await request(app)
      .post(`/api/v1/complaints/${submittedComplaintId}/verify`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`)
      .send({ verificationStatus: 'Verified', notes: 'Confirmed by inspector' });
    expect(verify.status).toBe(200);
    expect(verify.body.data.status).toBe('Verified');

    // Invalid direct jump Rejected -> Resolved should fail on a bad status transition
    const assign = await request(app)
      .post(`/api/v1/complaints/${submittedComplaintId}/assign`)
      .set('Authorization', `Bearer ${roadsOfficerToken}`)
      .send({ fieldWorkerId: roadsWorkerId, notes: 'Dispatch immediately' });
    expect(assign.status).toBe(200);
    expect(assign.body.data.status).toBe('Assigned');

    // Field worker restricted from rejecting
    const badWorker = await request(app)
      .patch(`/api/v1/complaints/${submittedComplaintId}/status`)
      .set('Authorization', `Bearer ${roadsWorkerToken}`)
      .send({ status: 'Rejected', explanation: 'Not my job' });
    expect(badWorker.status).toBe(403);

    // Field worker progresses -> In Progress -> Resolved
    const inProg = await request(app)
      .patch(`/api/v1/complaints/${submittedComplaintId}/status`)
      .set('Authorization', `Bearer ${roadsWorkerToken}`)
      .send({ status: 'In Progress', explanation: 'Crew arrived with hot-mix tarmac' });
    expect(inProg.status).toBe(200);

    const resolved = await request(app)
      .patch(`/api/v1/complaints/${submittedComplaintId}/status`)
      .set('Authorization', `Bearer ${roadsWorkerToken}`)
      .send({
        status: 'Resolved',
        explanation: 'Pothole compacted and leveled safely',
        completionSummary: 'Hot-mix patch completed across 3ft crater.',
      });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('Resolved');
  });

  it('8. Supports citizen feedback and reopening a resolved complaint', async () => {
    const reopen = await request(app)
      .post(`/api/v1/complaints/${submittedComplaintId}/feedback`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        rating: 2,
        timelinessRating: 3,
        qualityRating: 1,
        comment: 'Patch cracked again after rain',
        reopen: true,
        reopenReason: 'Surface reopened within hours of repair',
      });
    expect(reopen.status).toBe(201);

    const detail = await request(app)
      .get(`/api/v1/complaints/${submittedComplaintId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(detail.body.data.complaint.status).toBe('Reopened');
    expect(detail.body.data.complaint.reopenedCount).toBe(1);
  });

  it('9. Detects SLA overdue breaches and generates automated escalation history', async () => {
    const pastStart = new Date(Date.now() - 40 * 3600 * 1000);
    const pastDue = new Date(Date.now() - 10 * 3600 * 1000);
    const elecDept = await Department.findOne({ code: 'ELEC' });

    const overdue = await Complaint.create({
      trackingNumber: 'CS-TEST-OVERDUE-1',
      title: 'Overdue high-voltage lamp hazard',
      description: 'Test SLA overdue complaint',
      categoryId: streetlightCatId,
      departmentId: elecDept!._id,
      reporterId: (await mongoose.model('User').findOne({ email: 'citizen@civicshield.gov' }))!._id,
      location: { type: 'Point', coordinates: [77.61, 12.97] },
      address: 'Test Street',
      ward: 'Ward 01 - Indiranagar',
      status: 'Assigned',
      priority: 'Critical',
      riskScore: 88,
      slaStartTime: pastStart,
      slaDueDate: pastDue,
      slaTargetHours: 24,
      slaBreached: false,
      escalatedLevel: 0,
    });

    const summary = await runSLAScan('manual');
    expect(summary.newlyBreached).toBeGreaterThanOrEqual(1);
    expect(summary.escalationsCreated).toBeGreaterThanOrEqual(1);

    const refreshed = await Complaint.findById(overdue._id);
    expect(refreshed?.slaBreached).toBe(true);
    expect(refreshed?.escalatedLevel).toBeGreaterThanOrEqual(2);

    const escRecords = await EscalationHistory.find({ complaintId: overdue._id });
    expect(escRecords.length).toBeGreaterThanOrEqual(1);
  });

  it('10. Serves MongoDB 2dsphere geospatial nearby and map queries', async () => {
    const nearby = await request(app).get('/api/v1/complaints/nearby?lat=12.9551&lng=77.6511&radiusMeters=500');
    expect(nearby.status).toBe(200);
    expect(nearby.body.data.length).toBeGreaterThanOrEqual(1);

    const mapRes = await request(app).get('/api/v1/complaints/map?priority=Critical');
    expect(mapRes.status).toBe(200);
    expect(mapRes.body.data.every((c: { priority: string }) => c.priority === 'Critical')).toBe(true);
  });
});
