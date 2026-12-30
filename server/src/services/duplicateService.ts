import { Types } from 'mongoose';
import { Complaint, IComplaint } from '../models';
import { getSystemSettings } from './settingsService';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'to', 'for',
  'with', 'and', 'or', 'near', 'by', 'from', 'this', 'that', 'it', 'very', 'please',
  'fix', 'broken', 'issue', 'problem', 'report', 'area', 'road', 'street', 'there',
]);

export function tokenizeText(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

export function buildBigrams(text: string): Set<string> {
  const cleaned = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const bigrams = new Set<string>();
  for (let i = 0; i < cleaned.length - 1; i++) {
    bigrams.add(cleaned.slice(i, i + 2));
  }
  return bigrams;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function computeTextSimilarity(textA: string, textB: string): number {
  const tokenSim = jaccardSimilarity(tokenizeText(textA), tokenizeText(textB));
  const bigramSim = jaccardSimilarity(buildBigrams(textA), buildBigrams(textB));
  return Number((tokenSim * 0.65 + bigramSim * 0.35).toFixed(3));
}

export function haversineDistanceMeters(
  coordA: [number, number],
  coordB: [number, number]
): number {
  const [lng1, lat1] = coordA;
  const [lng2, lat2] = coordB;
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface DuplicateCandidate {
  complaint: {
    _id: Types.ObjectId;
    trackingNumber: string;
    title: string;
    description: string;
    status: string;
    priority: string;
    riskScore: number;
    ward: string;
    address: string;
    createdAt: Date;
    location: { type: 'Point'; coordinates: [number, number] };
    duplicateCount: number;
  };
  distanceMeters: number;
  textSimilarity: number;
  categoryMatch: boolean;
  recencyScore: number;
  combinedScore: number;
  matchReasons: string[];
}

export async function findDuplicateCandidates(
  target: Pick<IComplaint, 'title' | 'description' | 'categoryId' | 'location' | 'createdAt'> & {
    _id?: Types.ObjectId;
  }
): Promise<DuplicateCandidate[]> {
  const settings = await getSystemSettings();
  const { distanceMeters, timeWindowDays, textSimilarityThreshold, combinedScoreThreshold } =
    settings.duplicateDetection;

  const sinceDate = new Date(
    (target.createdAt ? new Date(target.createdAt).getTime() : Date.now()) -
      timeWindowDays * 24 * 60 * 60 * 1000
  );

  const query: Record<string, unknown> = {
    createdAt: { $gte: sinceDate },
    duplicateOf: null,
    status: { $nin: ['Rejected'] },
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: target.location.coordinates,
        },
        $maxDistance: distanceMeters,
      },
    },
  };

  if (target._id) {
    query._id = { $ne: target._id };
  }

  const nearby = await Complaint.find(query)
    .select('trackingNumber title description status priority riskScore ward address categoryId createdAt location duplicateCount')
    .limit(40)
    .lean();

  const sourceText = `${target.title} ${target.description}`;
  const targetCatId = target.categoryId.toString();
  const candidates: DuplicateCandidate[] = [];

  for (const item of nearby) {
    const dist = haversineDistanceMeters(target.location.coordinates, item.location.coordinates);
    const proximityScore = Math.max(0, 1 - dist / distanceMeters);
    const textSim = computeTextSimilarity(sourceText, `${item.title} ${item.description}`);
    const categoryMatch = item.categoryId.toString() === targetCatId;

    const daysApart = Math.abs(
      ((target.createdAt ? new Date(target.createdAt).getTime() : Date.now()) -
        new Date(item.createdAt).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    const recencyScore = Number(Math.max(0, 1 - daysApart / timeWindowDays).toFixed(2));

    const combinedScore = Number(
      (
        proximityScore * 0.4 +
        textSim * 0.3 +
        (categoryMatch ? 0.2 : 0) +
        recencyScore * 0.1
      ).toFixed(3)
    );

    if (
      combinedScore >= combinedScoreThreshold ||
      (categoryMatch && dist <= distanceMeters * 0.4 && textSim >= textSimilarityThreshold * 0.6)
    ) {
      const reasons: string[] = [];
      reasons.push(`${dist}m away (within ${distanceMeters}m radius)`);
      if (categoryMatch) reasons.push('Same issue category');
      if (textSim >= textSimilarityThreshold) {
        reasons.push(`Text similarity ${Math.round(textSim * 100)}%`);
      }
      reasons.push(`Reported ${Math.round(daysApart)} day(s) apart`);

      candidates.push({
        complaint: {
          _id: item._id as Types.ObjectId,
          trackingNumber: item.trackingNumber,
          title: item.title,
          description: item.description,
          status: item.status,
          priority: item.priority,
          riskScore: item.riskScore,
          ward: item.ward,
          address: item.address,
          createdAt: item.createdAt,
          location: item.location,
          duplicateCount: item.duplicateCount,
        },
        distanceMeters: dist,
        textSimilarity: textSim,
        categoryMatch,
        recencyScore,
        combinedScore,
        matchReasons: reasons,
      });
    }
  }

  return candidates.sort((a, b) => b.combinedScore - a.combinedScore).slice(0, 10);
}
