import bcrypt from 'bcryptjs';
import {
  AuditLog,
  Complaint,
  ComplaintAssignment,
  ComplaintCategory,
  ComplaintStatusHistory,
  Department,
  EscalationHistory,
  Feedback,
  Notification,
  SLAConfiguration,
  SystemSetting,
  User,
} from '../models';
import { calculateRiskScore } from '../services/riskScoringService';
import { calculateSLAForPriority } from '../services/slaService';
import { ComplaintStatus } from '../utils/constants';

export async function seedDatabase(options: { force?: boolean } = {}): Promise<void> {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !options.force) {
    console.log('[Seed] Database already populated; skipping auto-seed.');
    return;
  }

  if (options.force) {
    await Promise.all([
      User.deleteMany({}),
      Department.deleteMany({}),
      ComplaintCategory.deleteMany({}),
      Complaint.deleteMany({}),
      ComplaintStatusHistory.deleteMany({}),
      ComplaintAssignment.deleteMany({}),
      SLAConfiguration.deleteMany({}),
      EscalationHistory.deleteMany({}),
      Notification.deleteMany({}),
      Feedback.deleteMany({}),
      AuditLog.deleteMany({}),
      SystemSetting.deleteMany({}),
    ]);
  }

  console.log('[Seed] Populating CivicShield realistic municipal dataset...');

  // 1. System Settings
  await SystemSetting.create({ key: 'global' });

  // 2. SLA Configurations (configurable targets + multi-level escalations)
  await SLAConfiguration.insertMany([
    {
      priority: 'Critical',
      targetHours: 24,
      warningThresholdPercent: 70,
      escalationRules: [
        { level: 1, triggerAfterPercentOfSLA: 80, notifyRoles: ['officer'], label: 'Dept Lead Alert (80% SLA)' },
        { level: 2, triggerAfterPercentOfSLA: 100, notifyRoles: ['officer', 'admin'], label: 'SLA Breach — Commissioner Alert' },
        { level: 3, triggerAfterPercentOfSLA: 150, notifyRoles: ['admin', 'officer', 'field_worker'], label: 'Emergency Escalation (150% SLA)' },
      ],
    },
    {
      priority: 'High',
      targetHours: 48,
      warningThresholdPercent: 75,
      escalationRules: [
        { level: 1, triggerAfterPercentOfSLA: 100, notifyRoles: ['officer'], label: 'SLA Breach — Dept Supervisor' },
        { level: 2, triggerAfterPercentOfSLA: 140, notifyRoles: ['admin', 'officer'], label: 'Overdue High-Priority Escalation' },
      ],
    },
    {
      priority: 'Medium',
      targetHours: 120,
      warningThresholdPercent: 75,
      escalationRules: [
        { level: 1, triggerAfterPercentOfSLA: 100, notifyRoles: ['officer'], label: 'Standard Overdue Notice' },
        { level: 2, triggerAfterPercentOfSLA: 150, notifyRoles: ['admin'], label: 'Extended Backlog Escalation' },
      ],
    },
    {
      priority: 'Low',
      targetHours: 168,
      warningThresholdPercent: 80,
      escalationRules: [
        { level: 1, triggerAfterPercentOfSLA: 110, notifyRoles: ['officer'], label: 'Low-Priority Backlog Reminder' },
      ],
    },
  ]);

  // 3. Departments
  const [roadsDept, elecDept, waterDept, drainDept, sanitDept, trafficDept] = await Department.insertMany([
    {
      name: 'Roads & Civil Works Department',
      code: 'ROADS',
      description: 'Maintains asphalt roads, potholes, medians, footpaths, and bridges.',
      contactEmail: 'roads@civicshield.gov',
      contactPhone: '+91-80-2222-1001',
      slaMultiplier: 1,
    },
    {
      name: 'Electrical & Street Lighting Department',
      code: 'ELEC',
      description: 'Manages streetlights, smart poles, electrical cabinets, and dark-zone safety.',
      contactEmail: 'electrical@civicshield.gov',
      contactPhone: '+91-80-2222-1002',
      slaMultiplier: 1,
    },
    {
      name: 'Water Supply & Distribution Board',
      code: 'WATER',
      description: 'Handles pipeline leaks, valve bursts, water contamination, and pressure outages.',
      contactEmail: 'water@civicshield.gov',
      contactPhone: '+91-80-2222-1003',
      slaMultiplier: 0.9,
    },
    {
      name: 'Stormwater Drainage & Sewerage Dept',
      code: 'DRAIN',
      description: 'Prevents urban waterlogging, clogged culverts, broken manholes, and sewage overflow.',
      contactEmail: 'drainage@civicshield.gov',
      contactPhone: '+91-80-2222-1004',
      slaMultiplier: 1,
    },
    {
      name: 'Solid Waste & Sanitation Department',
      code: 'SANIT',
      description: 'Oversees garbage collection, illegal dumping clearance, and public hygiene.',
      contactEmail: 'sanitation@civicshield.gov',
      contactPhone: '+91-80-2222-1005',
      slaMultiplier: 1,
    },
    {
      name: 'Traffic Engineering & Public Assets Dept',
      code: 'TRAFFIC',
      description: 'Repairs traffic signals, signage, bollards, bus shelters, and public property.',
      contactEmail: 'traffic@civicshield.gov',
      contactPhone: '+91-80-2222-1006',
      slaMultiplier: 0.9,
    },
  ]);

  // 4. Categories (auto-routing mappings)
  const categories = await ComplaintCategory.insertMany([
    {
      name: 'Damaged Road',
      slug: 'damaged-road',
      description: 'Cracked asphalt, road cave-ins, uneven resurfacing.',
      defaultDepartmentId: roadsDept._id,
      baseSeverity: 4,
      safetyImpactWeight: 4,
      icon: 'construction',
      color: '#D97706',
    },
    {
      name: 'Pothole',
      slug: 'pothole',
      description: 'Deep potholes creating vehicle or pedestrian hazard.',
      defaultDepartmentId: roadsDept._id,
      baseSeverity: 4,
      safetyImpactWeight: 5,
      icon: 'alert-circle',
      color: '#EA580C',
    },
    {
      name: 'Broken Streetlight',
      slug: 'broken-streetlight',
      description: 'Non-functional streetlights, flickering poles, exposed wiring.',
      defaultDepartmentId: elecDept._id,
      baseSeverity: 3,
      safetyImpactWeight: 4,
      icon: 'lightbulb-off',
      color: '#CA8A04',
    },
    {
      name: 'Water Leakage',
      slug: 'water-leakage',
      description: 'Burst main lines, leaking valves, continuous potable water loss.',
      defaultDepartmentId: waterDept._id,
      baseSeverity: 4,
      safetyImpactWeight: 3,
      icon: 'droplets',
      color: '#0284C7',
    },
    {
      name: 'Drainage Problem',
      slug: 'drainage-problem',
      description: 'Blocked stormwater drains, open manholes, sewage overflow.',
      defaultDepartmentId: drainDept._id,
      baseSeverity: 4,
      safetyImpactWeight: 5,
      icon: 'waves',
      color: '#0D9488',
    },
    {
      name: 'Garbage Accumulation',
      slug: 'garbage-accumulation',
      description: 'Overflowing bins, uncollected waste piles, illegal dumping.',
      defaultDepartmentId: sanitDept._id,
      baseSeverity: 3,
      safetyImpactWeight: 3,
      icon: 'trash-2',
      color: '#16A34A',
    },
    {
      name: 'Damaged Public Property',
      slug: 'damaged-public-property',
      description: 'Broken bus shelters, park benches, guardrails, civic fencing.',
      defaultDepartmentId: trafficDept._id,
      baseSeverity: 2,
      safetyImpactWeight: 3,
      icon: 'shield-alert',
      color: '#7C3AED',
    },
    {
      name: 'Traffic Signal Problem',
      slug: 'traffic-signal-problem',
      description: 'Malfunctioning junction lights, missing countdowns, stuck red/green.',
      defaultDepartmentId: trafficDept._id,
      baseSeverity: 5,
      safetyImpactWeight: 5,
      icon: 'traffic-cone',
      color: '#DC2626',
    },
  ]);
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  // 5. Users (strong demo password hashed with bcrypt)
  const demoPassHash = await bcrypt.hash('JanSeva@2027', 10);

  const admin = await User.create({
    name: 'Dr. Kavitha Rao',
    email: 'kavitha.rao@civicshield.gov.in',
    passwordHash: demoPassHash,
    phone: '+91-98450-10001',
    role: 'admin',
    badgeNumber: 'ADM-001',
    ward: 'Ward 04 - MG Road Central',
  });

  const [roadsOfficer, elecOfficer, waterOfficer, drainOfficer, sanitOfficer, trafficOfficer] =
    await User.insertMany([
      {
        name: 'Rajesh Kulkarni',
        email: 'rajesh.kulkarni@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20001',
        role: 'officer',
        departmentId: roadsDept._id,
        badgeNumber: 'OFF-RDS-101',
      },
      {
        name: 'Meenakshi Iyer',
        email: 'meenakshi.iyer@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20002',
        role: 'officer',
        departmentId: elecDept._id,
        badgeNumber: 'OFF-ELC-102',
      },
      {
        name: 'Suresh Nair',
        email: 'suresh.nair@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20003',
        role: 'officer',
        departmentId: waterDept._id,
        badgeNumber: 'OFF-WTR-103',
      },
      {
        name: 'Anita Deshmukh',
        email: 'anita.deshmukh@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20004',
        role: 'officer',
        departmentId: drainDept._id,
        badgeNumber: 'OFF-DRN-104',
      },
      {
        name: 'Mohammed Irfan',
        email: 'mohammed.irfan@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20005',
        role: 'officer',
        departmentId: sanitDept._id,
        badgeNumber: 'OFF-SNT-105',
      },
      {
        name: 'Priya Menon',
        email: 'priya.menon@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-20006',
        role: 'officer',
        departmentId: trafficDept._id,
        badgeNumber: 'OFF-TRF-106',
      },
    ]);

  // Link head officers
  await Promise.all([
    Department.findByIdAndUpdate(roadsDept._id, { headOfficerId: roadsOfficer._id }),
    Department.findByIdAndUpdate(elecDept._id, { headOfficerId: elecOfficer._id }),
    Department.findByIdAndUpdate(waterDept._id, { headOfficerId: waterOfficer._id }),
    Department.findByIdAndUpdate(drainDept._id, { headOfficerId: drainOfficer._id }),
    Department.findByIdAndUpdate(sanitDept._id, { headOfficerId: sanitOfficer._id }),
    Department.findByIdAndUpdate(trafficDept._id, { headOfficerId: trafficOfficer._id }),
  ]);

  const [roadsWorker, roadsWorker2, elecWorker, waterWorker, drainWorker, trafficWorker] =
    await User.insertMany([
      {
        name: 'Vikram Gowda',
        email: 'vikram.gowda@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30001',
        role: 'field_worker',
        departmentId: roadsDept._id,
        badgeNumber: 'FLD-RDS-201',
        ward: 'Ward 01 - Indiranagar',
      },
      {
        name: 'Manjunath K',
        email: 'manjunath.k@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30002',
        role: 'field_worker',
        departmentId: roadsDept._id,
        badgeNumber: 'FLD-RDS-202',
        ward: 'Ward 02 - Koramangala',
      },
      {
        name: 'Deepak Shetty',
        email: 'deepak.shetty@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30003',
        role: 'field_worker',
        departmentId: elecDept._id,
        badgeNumber: 'FLD-ELC-203',
      },
      {
        name: 'Ravi Shankar',
        email: 'ravi.shankar@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30004',
        role: 'field_worker',
        departmentId: waterDept._id,
        badgeNumber: 'FLD-WTR-204',
      },
      {
        name: 'Karthik Babu',
        email: 'karthik.babu@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30005',
        role: 'field_worker',
        departmentId: drainDept._id,
        badgeNumber: 'FLD-DRN-205',
      },
      {
        name: 'Santosh Kumar',
        email: 'santosh.kumar@civicshield.gov.in',
        passwordHash: demoPassHash,
        phone: '+91-98450-30006',
        role: 'field_worker',
        departmentId: trafficDept._id,
        badgeNumber: 'FLD-TRF-206',
      },
    ]);

  const [citizen1, citizen2, citizen3] = await User.insertMany([
    {
      name: 'Aarav Sharma',
      email: 'aarav.sharma@citizen.in',
      passwordHash: demoPassHash,
      phone: '+91-99001-11111',
      role: 'citizen',
      ward: 'Ward 01 - Indiranagar',
    },
    {
      name: 'Neha Verma',
      email: 'neha.verma@citizen.in',
      passwordHash: demoPassHash,
      phone: '+91-99001-22222',
      role: 'citizen',
      ward: 'Ward 02 - Koramangala',
    },
    {
      name: 'Rohan Joshi',
      email: 'rohan.joshi@citizen.in',
      passwordHash: demoPassHash,
      phone: '+91-99001-33333',
      role: 'citizen',
      ward: 'Ward 04 - MG Road Central',
    },
  ]);

  // 6. Seed 30 realistic complaints across Bengaluru wards (with intentional clusters & duplicates!)
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000);
  const daysAgo = (d: number) => new Date(now - d * 24 * 3600 * 1000);

  const officerByDept = new Map<string, typeof roadsOfficer>([
    [roadsDept._id.toString(), roadsOfficer],
    [elecDept._id.toString(), elecOfficer],
    [waterDept._id.toString(), waterOfficer],
    [drainDept._id.toString(), drainOfficer],
    [sanitDept._id.toString(), sanitOfficer],
    [trafficDept._id.toString(), trafficOfficer],
  ]);

  const workerByDept = new Map<string, typeof roadsWorker>([
    [roadsDept._id.toString(), roadsWorker],
    [elecDept._id.toString(), elecWorker],
    [waterDept._id.toString(), waterWorker],
    [drainDept._id.toString(), drainWorker],
    [trafficDept._id.toString(), trafficWorker],
  ]);

  interface SeedComplaintSpec {
    slug: string;
    title: string;
    desc: string;
    lng: number;
    lat: number;
    address: string;
    ward: string;
    reporter: typeof citizen1;
    severity: number;
    safety: number;
    affected: number;
    sens: number;
    status: ComplaintStatus;
    createdAt: Date;
    resolvedAt?: Date;
    breached?: boolean;
    escalated?: number;
    assignWorker?: boolean;
  }

  const specs: SeedComplaintSpec[] = [
    // Cluster 1: Indiranagar 100ft Road (intentional pothole duplicate pair + streetlight)
    {
      slug: 'pothole',
      title: 'Deep pothole near Indiranagar 100ft Rd Metro Junction',
      desc: 'Large crater approx 3ft wide and 8 inches deep causing bikes to skid heavily during peak traffic hours near the metro entrance.',
      lng: 77.6412,
      lat: 12.9784,
      address: '100 Feet Road, near Indiranagar Metro Station Gate B',
      ward: 'Ward 01 - Indiranagar',
      reporter: citizen1,
      severity: 5,
      safety: 5,
      affected: 1200,
      sens: 5,
      status: 'Assigned',
      createdAt: hoursAgo(38),
      breached: true,
      escalated: 2,
      assignWorker: true,
    },
    {
      slug: 'pothole',
      title: 'Dangerous crater on 100ft Road by Indiranagar Metro Gate B',
      desc: 'Same huge pothole near metro station gate B is damaging car tires and caused a two-wheeler fall this morning. Needs urgent patch.',
      lng: 77.6419,
      lat: 12.9789,
      address: '100 Feet Road, opposite CMH Signal, Indiranagar',
      ward: 'Ward 01 - Indiranagar',
      reporter: citizen2,
      severity: 5,
      safety: 5,
      affected: 900,
      sens: 5,
      status: 'Submitted',
      createdAt: hoursAgo(12),
    },
    {
      slug: 'broken-streetlight',
      title: 'Six consecutive LED streetlights out on 12th Main Indiranagar',
      desc: 'Entire 400m stretch near the park and school crossing is pitch dark after 6:30 PM, creating severe pedestrian safety risk.',
      lng: 77.6401,
      lat: 12.9718,
      address: '12th Main Road, HAL 2nd Stage, Indiranagar',
      ward: 'Ward 01 - Indiranagar',
      reporter: citizen1,
      severity: 4,
      safety: 4,
      affected: 450,
      sens: 4,
      status: 'In Progress',
      createdAt: hoursAgo(26),
      assignWorker: true,
    },
    {
      slug: 'traffic-signal-problem',
      title: 'Traffic signal stuck flashing amber at CMH Hospital Junction',
      desc: 'Major intersection near hospital emergency access has malfunctioning red/green lamps causing gridlock and ambulance delays.',
      lng: 77.6388,
      lat: 12.9782,
      address: 'CMH Road & 100ft Road Junction, Indiranagar',
      ward: 'Ward 01 - Indiranagar',
      reporter: citizen3,
      severity: 5,
      safety: 5,
      affected: 2500,
      sens: 5,
      status: 'Verified',
      createdAt: hoursAgo(30),
      breached: true,
      escalated: 2,
    },
    // Cluster 2: Koramangala waterlogging & drainage hotspot
    {
      slug: 'drainage-problem',
      title: 'Open manhole without safety barricade on Sony World Signal Rd',
      desc: 'Heavy manhole lid collapsed leaving an unmarked 6ft drop along the pedestrian lane beside the bus stop.',
      lng: 77.6271,
      lat: 12.9352,
      address: '80 Feet Road, Sony World Junction, Koramangala 4th Block',
      ward: 'Ward 02 - Koramangala',
      reporter: citizen2,
      severity: 5,
      safety: 5,
      affected: 1500,
      sens: 5,
      status: 'In Progress',
      createdAt: hoursAgo(52),
      breached: true,
      escalated: 2,
      assignWorker: true,
    },
    {
      slug: 'drainage-problem',
      title: 'Stormwater drain choked causing knee-deep waterlogging',
      desc: 'Plastic debris and silt have blocked the roadside culvert, flooding ground-floor shops and main carriageway.',
      lng: 77.6285,
      lat: 12.9361,
      address: '1st Cross, Koramangala 4th Block',
      ward: 'Ward 02 - Koramangala',
      reporter: citizen1,
      severity: 4,
      safety: 4,
      affected: 600,
      sens: 3,
      status: 'Assigned',
      createdAt: hoursAgo(20),
      assignWorker: true,
    },
    {
      slug: 'water-leakage',
      title: 'High-pressure drinking water pipe burst flooding 6th Block lane',
      desc: 'Continuous gushing leak for over 8 hours wasting thousands of liters and weakening asphalt foundation near residential apartments.',
      lng: 77.6224,
      lat: 12.9389,
      address: '17th Main, Koramangala 6th Block',
      ward: 'Ward 02 - Koramangala',
      reporter: citizen2,
      severity: 4,
      safety: 4,
      affected: 800,
      sens: 3,
      status: 'Under Verification',
      createdAt: hoursAgo(14),
    },
    {
      slug: 'garbage-accumulation',
      title: 'Uncollected waste mound overflowing outside Koramangala Market',
      desc: 'Mixed garbage has piled up for 4 days causing foul odor, stray dog menace, and blocking footpath access.',
      lng: 77.6198,
      lat: 12.9344,
      address: '8th Block Market Road, Koramangala',
      ward: 'Ward 02 - Koramangala',
      reporter: citizen3,
      severity: 3,
      safety: 3,
      affected: 350,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(6),
      resolvedAt: daysAgo(2),
    },
    // Cluster 3: MG Road Central
    {
      slug: 'damaged-road',
      title: 'Sub-base road subsidence near Trinity Circle Metro pillar',
      desc: 'Asphalt sinking around 4 inches across the middle lane near metro pillar 84 creating sharp drop for commuters.',
      lng: 77.617,
      lat: 12.9733,
      address: 'MG Road near Trinity Circle',
      ward: 'Ward 04 - MG Road Central',
      reporter: citizen3,
      severity: 4,
      safety: 5,
      affected: 1800,
      sens: 4,
      status: 'Verified',
      createdAt: hoursAgo(18),
    },
    {
      slug: 'damaged-public-property',
      title: 'Shattered glass panel and bent roof at Brigade Rd bus shelter',
      desc: 'Loose acrylic sheet hanging over seating bench after heavy winds; could injure waiting commuters.',
      lng: 77.6075,
      lat: 12.9716,
      address: 'Brigade Road Cross, MG Road Central',
      ward: 'Ward 04 - MG Road Central',
      reporter: citizen3,
      severity: 3,
      safety: 3,
      affected: 220,
      sens: 4,
      status: 'Submitted',
      createdAt: hoursAgo(10),
    },
    {
      slug: 'broken-streetlight',
      title: 'Exposed live wires hanging from street pole near Cubbon Park Gate',
      desc: 'Junction box cover missing at pedestrian height with damp exposed cables.',
      lng: 77.5951,
      lat: 12.9762,
      address: 'Kasturba Road, Cubbon Park Gate 3',
      ward: 'Ward 04 - MG Road Central',
      reporter: citizen1,
      severity: 5,
      safety: 5,
      affected: 700,
      sens: 5,
      status: 'Assigned',
      createdAt: hoursAgo(22),
      assignWorker: true,
    },
    // Jayanagar
    {
      slug: 'water-leakage',
      title: 'Slow valve seepage at Jayanagar 4th Block Overhead Tank lane',
      desc: 'Constant pooling along curb causing moss growth and slippery pavement for senior citizens.',
      lng: 77.5838,
      lat: 12.9252,
      address: '11th Main, Jayanagar 4th Block',
      ward: 'Ward 03 - Jayanagar',
      reporter: citizen1,
      severity: 3,
      safety: 3,
      affected: 180,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(9),
      resolvedAt: daysAgo(5),
    },
    {
      slug: 'damaged-road',
      title: 'Cracked footpath tiles outside Jayanagar General Hospital',
      desc: 'Uneven broken slabs making wheelchair access extremely difficult at the outpatient entry.',
      lng: 77.5905,
      lat: 12.9288,
      address: '4th T Block, Jayanagar Hospital Road',
      ward: 'Ward 03 - Jayanagar',
      reporter: citizen2,
      severity: 3,
      safety: 4,
      affected: 400,
      sens: 5,
      status: 'In Progress',
      createdAt: hoursAgo(30),
      assignWorker: true,
    },
    // HSR Layout
    {
      slug: 'drainage-problem',
      title: 'Sewage backflow along 27th Main HSR Sector 1',
      desc: 'Overflowing sewage line producing unbearable stench outside residential apartments and clinic.',
      lng: 77.6512,
      lat: 12.9121,
      address: '27th Main Road, HSR Layout Sector 1',
      ward: 'Ward 07 - HSR Layout',
      reporter: citizen2,
      severity: 4,
      safety: 4,
      affected: 550,
      sens: 4,
      status: 'Assigned',
      createdAt: hoursAgo(62),
      breached: true,
      escalated: 1,
      assignWorker: true,
    },
    {
      slug: 'pothole',
      title: 'Series of potholes near Agara Lake flyover ramp',
      desc: 'Multiple sharp-edged potholes on descending flyover ramp forcing sudden lane swerves.',
      lng: 77.6442,
      lat: 12.9182,
      address: 'Outer Ring Road, Agara Lake Ramp',
      ward: 'Ward 07 - HSR Layout',
      reporter: citizen1,
      severity: 4,
      safety: 5,
      affected: 1600,
      sens: 4,
      status: 'Submitted',
      createdAt: hoursAgo(8),
    },
    // Whitefield
    {
      slug: 'traffic-signal-problem',
      title: 'Countdown timer and pedestrian signal dead at Hope Farm Junction',
      desc: 'Schoolchildren and IT commuters unable to safely cross four-lane intersection during peak hours.',
      lng: 77.7499,
      lat: 12.9853,
      address: 'Hope Farm Circle, Whitefield Main Road',
      ward: 'Ward 06 - Whitefield',
      reporter: citizen3,
      severity: 4,
      safety: 5,
      affected: 1100,
      sens: 4,
      status: 'Under Verification',
      createdAt: hoursAgo(16),
    },
    {
      slug: 'garbage-accumulation',
      title: 'Construction debris dumped on ITPL Backgate footpath',
      desc: 'Concrete rubble and plastic waste dumped overnight obstructing pedestrian walkway.',
      lng: 77.7361,
      lat: 12.9841,
      address: 'ITPL Backgate Road, Whitefield',
      ward: 'Ward 06 - Whitefield',
      reporter: citizen2,
      severity: 2,
      safety: 2,
      affected: 120,
      sens: 2,
      status: 'Resolved',
      createdAt: daysAgo(12),
      resolvedAt: daysAgo(8),
    },
    // Malleshwaram
    {
      slug: 'broken-streetlight',
      title: 'Park perimeter lights flickering on Sampige Road 8th Cross',
      desc: 'Evening walkers report intermittent blackout along west boundary wall.',
      lng: 77.5712,
      lat: 13.0031,
      address: 'Sampige Road, 8th Cross, Malleshwaram',
      ward: 'Ward 05 - Malleshwaram',
      reporter: citizen1,
      severity: 2,
      safety: 3,
      affected: 150,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(15),
      resolvedAt: daysAgo(11),
    },
    {
      slug: 'water-leakage',
      title: 'Underground main seepage cracking 15th Cross pavement',
      desc: 'Clean water bubbling through asphalt joint near transformer yard.',
      lng: 77.5681,
      lat: 13.0067,
      address: '15th Cross, Margosa Road, Malleshwaram',
      ward: 'Ward 05 - Malleshwaram',
      reporter: citizen3,
      severity: 4,
      safety: 4,
      affected: 500,
      sens: 4,
      status: 'In Progress',
      createdAt: hoursAgo(30),
      assignWorker: true,
    },
    // Hebbal
    {
      slug: 'damaged-road',
      title: 'Worn expansion joint causing harsh jolts on Hebbal Flyover',
      desc: 'Exposed metal strip near north-bound descent damaging tires and risking skids.',
      lng: 77.5913,
      lat: 13.0358,
      address: 'Bellary Road, Hebbal Flyover Northbound',
      ward: 'Ward 08 - Hebbal',
      reporter: citizen1,
      severity: 4,
      safety: 5,
      affected: 2000,
      sens: 4,
      status: 'Verified',
      createdAt: hoursAgo(28),
    },
    // Rajajinagar
    {
      slug: 'damaged-public-property',
      title: 'Broken guardrail along Dr. Rajkumar Rd median',
      desc: 'Damaged steel divider leaves jagged edges protruding into the right overtaking lane.',
      lng: 77.5554,
      lat: 12.9982,
      address: 'Dr. Rajkumar Road, Rajajinagar 2nd Block',
      ward: 'Ward 09 - Rajajinagar',
      reporter: citizen2,
      severity: 3,
      safety: 4,
      affected: 600,
      sens: 3,
      status: 'Assigned',
      createdAt: hoursAgo(40),
      assignWorker: true,
    },
    // Electronic City
    {
      slug: 'garbage-accumulation',
      title: 'Illegal dumping lot near Neeladri Road bus bay',
      desc: 'Large heap of wet and dry waste expanding onto road shoulder.',
      lng: 77.6602,
      lat: 12.8452,
      address: 'Neeladri Road, Electronic City Phase 1',
      ward: 'Ward 10 - Electronic City',
      reporter: citizen3,
      severity: 3,
      safety: 3,
      affected: 300,
      sens: 2,
      status: 'Submitted',
      createdAt: hoursAgo(6),
    },
    // Historical resolved complaints for multi-week trend analysis
    {
      slug: 'pothole',
      title: 'Pothole cluster filled near Domlur Inner Ring Rd',
      desc: 'Severe surface rutting repaired after monsoon damage.',
      lng: 77.6381,
      lat: 12.961,
      address: 'Inner Ring Road, Domlur',
      ward: 'Ward 01 - Indiranagar',
      reporter: citizen1,
      severity: 4,
      safety: 4,
      affected: 750,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(21),
      resolvedAt: daysAgo(18),
    },
    {
      slug: 'broken-streetlight',
      title: 'Dark zone near Koramangala BDA Complex restored',
      desc: 'Replaced blown feeder fuse and two LED luminaire units.',
      lng: 77.6241,
      lat: 12.9312,
      address: 'BDA Complex Road, Koramangala 3rd Block',
      ward: 'Ward 02 - Koramangala',
      reporter: citizen2,
      severity: 3,
      safety: 4,
      affected: 400,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(28),
      resolvedAt: daysAgo(25),
    },
    {
      slug: 'water-leakage',
      title: 'Service line leak repaired on Cunningham Road',
      desc: 'Joint clamp replaced and pavement patched.',
      lng: 77.5961,
      lat: 12.9891,
      address: 'Cunningham Road, near Sigma Mall',
      ward: 'Ward 04 - MG Road Central',
      reporter: citizen3,
      severity: 3,
      safety: 3,
      affected: 320,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(35),
      resolvedAt: daysAgo(32),
    },
    {
      slug: 'drainage-problem',
      title: 'Blocked grate cleared near HSR BDA park entrance',
      desc: 'Desilted catch pit ahead of heavy rains.',
      lng: 77.6391,
      lat: 12.9112,
      address: '14th Main, HSR Sector 3',
      ward: 'Ward 07 - HSR Layout',
      reporter: citizen2,
      severity: 3,
      safety: 3,
      affected: 250,
      sens: 2,
      status: 'Resolved',
      createdAt: daysAgo(42),
      resolvedAt: daysAgo(39),
    },
    {
      slug: 'garbage-accumulation',
      title: 'Market overflow cleared near Jayanagar Shopping Complex',
      desc: 'Additional compactor vehicle deployed.',
      lng: 77.5844,
      lat: 12.9295,
      address: '4th Block Shopping Complex, Jayanagar',
      ward: 'Ward 03 - Jayanagar',
      reporter: citizen1,
      severity: 2,
      safety: 2,
      affected: 200,
      sens: 2,
      status: 'Resolved',
      createdAt: daysAgo(49),
      resolvedAt: daysAgo(47),
    },
    {
      slug: 'pothole',
      title: 'Patchwork completed on Outer Ring Road Bellandur',
      desc: 'Cold-mix tarmac laid across two wheel tracks.',
      lng: 77.6761,
      lat: 12.9261,
      address: 'ORR Service Lane, Bellandur',
      ward: 'Ward 07 - HSR Layout',
      reporter: citizen3,
      severity: 3,
      safety: 4,
      affected: 500,
      sens: 3,
      status: 'Resolved',
      createdAt: daysAgo(56),
      resolvedAt: daysAgo(52),
    },
  ];

  const createdComplaints = [];
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const cat = catBySlug.get(s.slug)!;
    const deptId = cat.defaultDepartmentId;
    const officer = officerByDept.get(deptId.toString()) || roadsOfficer;
    const worker = s.assignWorker
      ? s.ward.includes('Koramangala') && deptId.toString() === roadsDept._id.toString()
        ? roadsWorker2
        : workerByDept.get(deptId.toString()) || roadsWorker
      : null;

    const risk = await calculateRiskScore({
      categoryId: cat._id,
      severity: s.severity,
      publicSafetyImpact: s.safety,
      affectedPeopleCount: s.affected,
      locationSensitivity: s.sens,
      coordinates: [s.lng, s.lat],
      createdAt: s.createdAt,
    });

    const sla = await calculateSLAForPriority(risk.priority, s.createdAt, 1);
    const trackingNumber = `CS-2026-${String(101 + i).padStart(5, '0')}`;

    const complaint = await Complaint.create({
      trackingNumber,
      title: s.title,
      description: s.desc,
      categoryId: cat._id,
      departmentId: deptId,
      reporterId: s.reporter._id,
      assignedOfficerId: officer._id,
      assignedWorkerId: worker?._id || null,
      location: { type: 'Point', coordinates: [s.lng, s.lat] },
      address: s.address,
      ward: s.ward,
      incidentDate: s.createdAt,
      contactPhone: s.reporter.phone,
      contactEmail: s.reporter.email,
      status: s.status,
      severity: s.severity,
      publicSafetyImpact: s.safety,
      affectedPeopleCount: s.affected,
      locationSensitivity: s.sens,
      priority: risk.priority,
      riskScore: risk.riskScore,
      riskBreakdown: risk.riskBreakdown,
      riskModelLabel: risk.modelLabel,
      slaConfigId: sla.slaConfigId,
      slaStartTime: sla.slaStartTime,
      slaDueDate: s.breached ? hoursAgo(6) : sla.slaDueDate,
      slaTargetHours: sla.slaTargetHours,
      slaBreached: Boolean(s.breached),
      slaWarningTriggered: Boolean(s.breached),
      escalatedLevel: s.escalated || 0,
      verificationStatus: ['Verified', 'Assigned', 'In Progress', 'Resolved'].includes(s.status)
        ? 'Verified'
        : 'Pending',
      verifiedBy: ['Verified', 'Assigned', 'In Progress', 'Resolved'].includes(s.status)
        ? officer._id
        : null,
      verifiedAt: ['Verified', 'Assigned', 'In Progress', 'Resolved'].includes(s.status)
        ? new Date(s.createdAt.getTime() + 2 * 3600 * 1000)
        : undefined,
      completionSummary:
        s.status === 'Resolved'
          ? 'Field team completed corrective restoration and cleared hazard area. Verified against photographic evidence.'
          : '',
      resolvedAt: s.resolvedAt,
      createdAt: s.createdAt,
      updatedAt: s.resolvedAt || s.createdAt,
    });

    createdComplaints.push(complaint);

    await ComplaintStatusHistory.create({
      complaintId: complaint._id,
      fromStatus: null,
      toStatus: 'Submitted',
      changedBy: s.reporter._id,
      changedByName: s.reporter.name,
      changedByRole: 'citizen',
      explanation: `Initial report submitted and auto-routed via category "${cat.name}".`,
      createdAt: s.createdAt,
    });

    if (s.status !== 'Submitted') {
      await ComplaintStatusHistory.create({
        complaintId: complaint._id,
        fromStatus: 'Submitted',
        toStatus: s.status,
        changedBy: officer._id,
        changedByName: officer.name,
        changedByRole: 'officer',
        explanation:
          s.status === 'Resolved'
            ? 'Field repair verified and closed.'
            : `Case transitioned to ${s.status} by department operations.`,
        createdAt: s.resolvedAt || new Date(s.createdAt.getTime() + 4 * 3600 * 1000),
      });
    }

    await ComplaintAssignment.create({
      complaintId: complaint._id,
      departmentId: deptId,
      officerId: officer._id,
      fieldWorkerId: worker?._id || null,
      assignedBy: officer._id,
      assignmentType: worker ? 'field_dispatch' : 'auto_route',
      notes: worker ? `Dispatched to field unit ${worker.name}` : 'Auto-routed by category mapping',
      isActive: true,
      assignedAt: s.createdAt,
    });

    if (s.escalated && s.escalated > 0) {
      await EscalationHistory.create({
        complaintId: complaint._id,
        departmentId: deptId,
        level: s.escalated,
        ruleLabel: `SLA Breach — Level ${s.escalated} Escalation`,
        reason: `Complaint exceeded its ${sla.slaTargetHours}h target window without closure.`,
        triggeredBy: 'system_cron',
        notifiedUserIds: [officer._id, admin._id],
        createdAt: hoursAgo(4),
      });
    }

    if (s.status === 'Resolved') {
      await Feedback.create({
        complaintId: complaint._id,
        citizenId: s.reporter._id,
        departmentId: deptId,
        rating: i % 2 === 0 ? 5 : 4,
        timelinessRating: i % 3 === 0 ? 5 : 4,
        qualityRating: 5,
        comment:
          i % 2 === 0
            ? 'Prompt action and durable repair. Street is much safer now.'
            : 'Resolved well within reasonable time. Good follow-up notification.',
        reopened: false,
      });
    }
  }

  // Sample notifications for demo accounts
  await Notification.insertMany([
    {
      recipientId: citizen1._id,
      complaintId: createdComplaints[0]._id,
      type: 'assignment',
      title: `Field Unit Assigned: ${createdComplaints[0].trackingNumber}`,
      message: `Vikram Gowda (Roads & Civil Works) has been assigned to resolve your pothole report on 100 Feet Road.`,
      isRead: false,
    },
    {
      recipientId: citizen1._id,
      complaintId: createdComplaints[2]._id,
      type: 'status_change',
      title: `Work In Progress: ${createdComplaints[2].trackingNumber}`,
      message: `Electrical crew is replacing faulty LED fixtures along 12th Main Indiranagar.`,
      isRead: false,
    },
    {
      recipientId: roadsOfficer._id,
      complaintId: createdComplaints[0]._id,
      type: 'escalation',
      title: `SLA Breached: ${createdComplaints[0].trackingNumber}`,
      message: `Critical pothole near Indiranagar Metro has breached its 24h SLA deadline.`,
      isRead: false,
    },
    {
      recipientId: roadsWorker._id,
      complaintId: createdComplaints[0]._id,
      type: 'assignment',
      title: `Urgent Dispatch: ${createdComplaints[0].trackingNumber}`,
      message: `Please inspect and upload before/after repair evidence at 100 Feet Road Gate B.`,
      isRead: false,
    },
    {
      recipientId: admin._id,
      complaintId: createdComplaints[3]._id,
      type: 'escalation',
      title: `Escalation L2: ${createdComplaints[3].trackingNumber}`,
      message: `Traffic signal failure at CMH Hospital Junction escalated to Commissioner oversight.`,
      isRead: false,
    },
  ]);

  await AuditLog.insertMany([
    {
      actorEmail: 'system',
      actorRole: 'system',
      action: 'SYSTEM_SEED_COMPLETE',
      resourceType: 'Database',
      details: {
        departments: 6,
        categories: categories.length,
        complaints: createdComplaints.length,
        users: 16,
      },
      status: 'success',
    },
    {
      actorId: admin._id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: 'SLA_CONFIG_VERIFIED',
      resourceType: 'SLAConfiguration',
      details: { criticalHours: 24, highHours: 48, mediumHours: 120, lowHours: 168 },
      status: 'success',
    },
  ]);

  console.log(`[Seed] Completed! Created ${createdComplaints.length} complaints, 6 departments, 8 categories, 16 users.`);
}
