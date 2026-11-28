import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

type ReadAnalysesPayload = {
  studentId?: string;
  jobId?: string;
  maxCount?: number;
};

function validId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 &&
    value.length <= 1500 && !value.includes("/");
}

// Check the canonical class membership, not a client-provided class ID or role.
export async function teacherCanReadStudent(
  teacherId: string,
  studentId: string,
): Promise<boolean> {
  const db = getFirestore();
  const follow = await db.doc(
    `teachers/${teacherId}/followedStudents/${studentId}`,
  ).get();
  if (follow.data()?.status === "active") return true;

  const memberships = await db.collectionGroup("students")
    .where("studentId", "==", studentId).get();
  const activeMemberships = memberships.docs.filter((member) =>
    member.id === studentId && member.data().status === "active" &&
    member.ref.parent.parent?.parent.id === "classes",
  );
  if (activeMemberships.length === 0) return false;

  const classes = await db.getAll(...activeMemberships.map((member) =>
    member.ref.parent.parent!,
  ));
  return classes.some((classDoc) =>
    classDoc.data()?.teacherId === teacherId &&
    classDoc.data()?.status === "active",
  );
}

async function assertAnalysisAccess(uid: string, studentId: string) {
  if (uid === studentId) return;

  const db = getFirestore();
  const profile = await db.doc(`users/${uid}`).get();
  if (profile.data()?.role === "teacher" &&
    await teacherCanReadStudent(uid, studentId)) return;

  if (profile.data()?.role === "parent") {
    const child = await db.doc(`parents/${uid}/children/${studentId}`).get();
    if (child.data()?.status === "approved") return;
  }

  throw new HttpsError("permission-denied", "Bu öğrencinin analizlerine erişimin yok.");
}

function serializeJob(snapshot: FirebaseFirestore.DocumentSnapshot) {
  const data = snapshot.data()!;
  // Callable responses use numbers for dates; the client restores Timestamps.
  for (const key of ["createdAt", "updatedAt", "startedAt", "completedAt", "failedAt"]) {
    if (data[key] instanceof Timestamp) data[key] = data[key].toMillis();
  }
  return { ...data, id: snapshot.id };
}

export const readStudentAnalyses = onCall<ReadAnalysesPayload>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Giriş yapmalısın.");

  const { studentId, jobId, maxCount } = request.data ?? {};
  const db = getFirestore();

  if (jobId !== undefined) {
    if (!validId(jobId)) throw new HttpsError("invalid-argument", "Geçersiz analiz.");
    const job = await db.doc(`analysisJobs/${jobId}`).get();
    // Do not disclose whether another user's inaccessible job exists.
    if (!job.exists || !validId(job.data()?.userId)) {
      throw new HttpsError("permission-denied", "Analize erişilemiyor.");
    }
    await assertAnalysisAccess(uid, job.data()!.userId);
    return { jobs: [serializeJob(job)] };
  }

  if (!validId(studentId)) {
    throw new HttpsError("invalid-argument", "Geçersiz öğrenci.");
  }
  if (maxCount !== undefined &&
    (!Number.isInteger(maxCount) || maxCount < 1 || maxCount > 1000)) {
    throw new HttpsError("invalid-argument", "Geçersiz analiz sayısı.");
  }
  await assertAnalysisAccess(uid, studentId);

  let jobsQuery = db.collection("analysisJobs")
    .where("userId", "==", studentId)
    .where("status", "==", "completed")
    .orderBy("completedAt", "desc");
  if (maxCount !== undefined) jobsQuery = jobsQuery.limit(maxCount);
  const jobs = await jobsQuery.get();
  return { jobs: jobs.docs.map(serializeJob) };
});
