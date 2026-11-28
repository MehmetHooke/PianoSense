// Run with: firebase emulators:exec --only firestore --project demo-pianosense "node tests/classroom-access.cjs"
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const ts = require("typescript");
const admin = require("../functions/node_modules/firebase-admin");
const client = require("firebase/firestore");
const { initializeApp, deleteApp } = require("firebase/app");

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("These tests require the Firestore emulator; production access is forbidden.");
}
const projectId = "demo-pianosense";
admin.initializeApp({ projectId });
const adminDb = admin.firestore();
const { readStudentAnalyses } = require("../functions/lib/studentAnalysisAccess");
const apps = [];

function database(uid) {
  const app = initializeApp({ projectId, apiKey: "demo-key" }, uid);
  apps.push(app);
  const db = client.getFirestore(app);
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
  client.connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { sub: uid } });
  return db;
}

// Execute the real client services with an isolated authenticated emulator DB.
function service(name, db) {
  const filename = path.resolve(__dirname, `../src/services/${name}.ts`);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = createRequire(filename);
  new Function("require", "module", "exports", source)(
    (id) => {
      if (id === "@/src/services/firebase") return { db, functions: {} };
      // Exercise the client transport conversion against the actual callable handler.
      if (id === "firebase/functions") return {
        httpsCallable: () => async (data) => ({ data: await read(db.app.name, data) }),
      };
      return localRequire(id);
    },
    module, module.exports,
  );
  return module.exports;
}

const teacherDb = database("teacher");
const studentDb = database("student");
const otherDb = database("other");
const classes = service("classroomService", teacherDb);
const studentClasses = service("classroomService", studentDb);
const otherClasses = service("classroomService", otherDb);
const follows = service("teacherStudentService", teacherDb);
const analyses = service("analysisJobService", teacherDb);

async function read(uid, data = { studentId: "student" }) {
  return readStudentAnalyses.run({ auth: { uid }, data });
}
async function denied(action) {
  await assert.rejects(action, (error) => error.code === "permission-denied");
}
async function check(name, action) {
  await action();
  console.log(`PASS ${name}`);
}

async function main() {
  const batch = adminDb.batch();
  for (const [uid, role] of [["teacher", "teacher"], ["other", "teacher"], ["student", "student"], ["parent", "parent"]]) {
    batch.set(adminDb.doc(`users/${uid}`), {
      role, studentCode: "ABC123", displayName: uid, name: uid, surname: "Test", profileImageId: "profile-boy-1",
    });
  }
  for (const classId of ["a", "b"]) {
    batch.set(adminDb.doc(`classes/${classId}`), {
      teacherId: "teacher", name: classId, joinCode: classId.toUpperCase(), status: "active", studentCount: 0,
    });
  }
  batch.set(adminDb.doc("analysisJobs/job"), {
    userId: "student", teacherId: "teacher", status: "completed", completedAt: admin.firestore.Timestamp.now(),
  });
  await batch.commit();

  await check("push tokens remain private and manageable by their owner", async () => {
    const tokenRef = client.doc(studentDb, "users/student/pushTokens/test-device");
    await client.setDoc(tokenRef, { token: "test-token" });
    assert.equal((await client.getDocFromServer(tokenRef)).data().token, "test-token");
    await client.updateDoc(tokenRef, { token: "updated-token" });
    await denied(() => client.getDocFromServer(client.doc(teacherDb, "users/student/pushTokens/test-device")));
    await denied(() => client.setDoc(client.doc(teacherDb, "users/student/pushTokens/test-device"), { token: "other-token" }));
    await client.deleteDoc(tokenRef);
  });

  await check("joining two classes does not create a separate follow", async () => {
    await studentClasses.joinClassByCode({ studentId: "student", joinCode: "A" });
    await studentClasses.joinClassByCode({ studentId: "student", joinCode: "B" });
    assert.equal((await adminDb.doc("teachers/teacher/followedStudents/student").get()).exists, false);
    assert.equal((await read("teacher")).jobs.length, 1);
  });
  await check("unfollowing keeps both class memberships and analysis access", async () => {
    await follows.followStudentByCode({ teacherId: "teacher", studentCode: "ABC123" });
    await follows.unfollowStudent({ teacherId: "teacher", studentId: "student" });
    assert.equal((await adminDb.doc("classes/a/students/student").get()).data().status, "active");
    assert.equal((await read("teacher", { jobId: "job" })).jobs.length, 1);
    const jobs = await analyses.getCompletedAnalysisJobsByUser("student", 5);
    assert.equal(jobs.length, 1);
    assert.ok(jobs[0].completedAt.toDate() instanceof Date);
    assert.equal((await analyses.getAnalysisJobById("job")).id, "job");
  });
  await check("removal updates both mirrors and count; another class retains access", async () => {
    await classes.removeStudentFromClass({ teacherId: "teacher", classId: "a", studentId: "student" });
    assert.equal((await adminDb.doc("classes/a/students/student").get()).data().status, "removed");
    assert.equal((await adminDb.doc("users/student/classes/a").get()).data().status, "removed");
    assert.equal((await adminDb.doc("classes/a").get()).data().studentCount, 0);
    assert.equal((await read("teacher")).jobs.length, 1);
    await classes.removeStudentFromClass({ teacherId: "teacher", classId: "a", studentId: "student" });
    assert.equal((await adminDb.doc("classes/a").get()).data().studentCount, 0);
  });
  await check("another teacher and the student cannot remove memberships", async () => {
    await denied(() => otherClasses.removeStudentFromClass({ teacherId: "other", classId: "b", studentId: "student" }));
    await denied(() => client.updateDoc(client.doc(studentDb, "classes/b/students/student"), { status: "removed" }));
    await denied(() => client.updateDoc(client.doc(studentDb, "users/student/classes/b"), { status: "left" }));
  });
  await check("last class removal revokes both list and individual analysis access", async () => {
    await classes.removeStudentFromClass({ teacherId: "teacher", classId: "b", studentId: "student" });
    await denied(() => read("teacher"));
    await denied(() => read("teacher", { jobId: "job" }));
    await denied(() => client.getDocFromServer(client.doc(teacherDb, "analysisJobs/job")));
    await denied(() => read("other"));
    await denied(() => analyses.getCompletedAnalysisJobsByUser("student"));
    await denied(() => analyses.getAnalysisJobById("job"));
  });
  await check("independent follow retains access after class removal", async () => {
    await follows.followStudentByCode({ teacherId: "teacher", studentCode: "ABC123" });
    assert.equal((await read("teacher")).jobs.length, 1);
    await follows.unfollowStudent({ teacherId: "teacher", studentId: "student" });
    await denied(() => read("teacher"));
  });
  await check("removed student can rejoin by code without restoring a follow", async () => {
    await studentClasses.joinClassByCode({ studentId: "student", joinCode: "B" });
    assert.equal((await adminDb.doc("classes/b").get()).data().studentCount, 1);
    assert.equal((await adminDb.doc("teachers/teacher/followedStudents/student").get()).data().status, "removed");
    await assert.rejects(() => studentClasses.joinClassByCode({ studentId: "student", joinCode: "B" }));
    assert.equal((await adminDb.doc("classes/b").get()).data().studentCount, 1);
  });
  await check("archived classes grant no access; owner and approved parent retain access", async () => {
    await classes.deleteClass({ teacherId: "teacher", classId: "b" });
    await denied(() => read("teacher"));
    assert.equal((await read("student")).jobs.length, 1);
    await denied(() => read("parent"));
    await adminDb.doc("parents/parent/children/student").set({ status: "approved" });
    assert.equal((await read("parent")).jobs.length, 1);
    await assert.rejects(() => studentClasses.joinClassByCode({ studentId: "student", joinCode: "B" }));
  });
  await check("students cannot recreate teacher follow relationships", async () => {
    await denied(() => client.updateDoc(client.doc(studentDb, "teachers/teacher/followedStudents/student"), { status: "active" }));
  });
  await check("callable rejects missing authentication and malformed parameters", async () => {
    await assert.rejects(() => readStudentAnalyses.run({ data: { studentId: "student" } }),
      (error) => error.code === "unauthenticated");
    await assert.rejects(() => read("teacher", { studentId: "../student" }),
      (error) => error.code === "invalid-argument");
    await assert.rejects(() => read("teacher", { studentId: "student", maxCount: -1 }),
      (error) => error.code === "invalid-argument");
  });
}

main().then(() => console.log("All classroom access scenarios passed.")).catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await Promise.all(apps.map(deleteApp));
  await admin.app().delete();
});
