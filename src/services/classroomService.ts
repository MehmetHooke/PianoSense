// src\services\classroomService.ts
import { db } from "@/src/services/firebase";
import type {
  ClassStudent,
  StudentClass,
  TeacherClass,
} from "@/src/types/classroom";
import type { UserProfile } from "@/src/types/userProfile";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";

const JOIN_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeJoinCode(code: string) {
  return code.trim().toUpperCase();
}

function generateJoinCode(length = 6) {
  let code = "";

  for (let i = 0; i < length; i += 1) {
    code += JOIN_CODE_CHARS[Math.floor(Math.random() * JOIN_CODE_CHARS.length)];
  }

  return code;
}

async function createUniqueJoinCode() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateJoinCode();

    const classesQuery = query(
      collection(db, "classes"),
      where("joinCode", "==", code),
      limit(1),
    );

    const snapshot = await getDocs(classesQuery);

    if (snapshot.empty) {
      return code;
    }
  }

  throw new Error("Sınıf kodu üretilemedi. Lütfen tekrar dene.");
}

export async function createClass(params: { teacherId: string; name: string }) {
  const className = params.name.trim();

  if (!className) {
    throw new Error("Lütfen sınıf adı gir.");
  }

  const joinCode = await createUniqueJoinCode();
  const classRef = doc(collection(db, "classes"));

  const newClass = {
    teacherId: params.teacherId,
    name: className,
    joinCode,
    status: "active",
    studentCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await runTransaction(db, async (transaction) => {
    transaction.set(classRef, newClass);
  });

  return {
    id: classRef.id,
    teacherId: params.teacherId,
    name: className,
    joinCode,
    status: "active",
    studentCount: 0,
  } as TeacherClass;
}

export function listenTeacherClasses(
  teacherId: string,
  callback: (classes: TeacherClass[]) => void,
  onError?: (error: unknown) => void,
) {
  const classesQuery = query(
    collection(db, "classes"),
    where("teacherId", "==", teacherId),
    where("status", "==", "active"),
    orderBy("createdAt", "desc"),
  );

  return onSnapshot(
    classesQuery,
    (snapshot) => {
      const classes = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();

        return {
          id: docSnap.id,
          teacherId: data.teacherId ?? teacherId,
          name: data.name ?? "İsimsiz Sınıf",
          joinCode: data.joinCode ?? "",
          status: data.status ?? "active",
          studentCount: data.studentCount ?? 0,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        } as TeacherClass;
      });

      callback(classes);
    },
    onError,
  );
}

export function listenStudentClasses(
  studentId: string,
  callback: (classes: StudentClass[]) => void,
  onError?: (error: unknown) => void,
) {
  const classesQuery = query(
    collection(db, "users", studentId, "classes"),
    where("status", "==", "active"),
    where("classStatus", "==", "active"),
    orderBy("joinedAt", "desc"),
  );

  return onSnapshot(
    classesQuery,
    (snapshot) => {
      const classes = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();

        return {
          classId: data.classId ?? docSnap.id,
          teacherId: data.teacherId ?? "",
          className: data.className ?? "İsimsiz Sınıf",
          joinCode: data.joinCode ?? "",
          status: data.status ?? "active",
          classStatus: data.classStatus ?? "active",
          joinedAt: data.joinedAt,
        } as StudentClass;
      });

      callback(classes);
    },
    onError,
  );
}

export function listenClassStudents(
  classId: string,
  callback: (students: ClassStudent[]) => void,
  onError?: (error: unknown) => void,
) {
  const studentsRef = collection(db, "classes", classId, "students");

  return onSnapshot(
    studentsRef,
    (snapshot) => {
      const students = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();

          return {
            studentId: data.studentId ?? docSnap.id,
            studentCode: data.studentCode ?? "",
            displayName: data.displayName ?? "İsimsiz Öğrenci",
            name: data.name ?? "",
            surname: data.surname ?? "",
            profileImageId: data.profileImageId ?? "profile-boy-1",
            status: data.status ?? "active",
            joinedAt: data.joinedAt,
          } as ClassStudent;
        })
        .filter((student) => student.status === "active");

      callback(students);
    },
    onError,
  );
}

export async function joinClassByCode(params: {
  studentId: string;
  joinCode: string;
}) {
  const code = normalizeJoinCode(params.joinCode);

  if (!code) {
    throw new Error("Lütfen sınıf kodu gir.");
  }

  const classesQuery = query(
    collection(db, "classes"),
    where("joinCode", "==", code),
    where("status", "==", "active"),
    limit(1),
  );

  const classSnapshot = await getDocs(classesQuery);

  if (classSnapshot.empty) {
    throw new Error("Bu koda sahip aktif sınıf bulunamadı.");
  }

  const classDoc = classSnapshot.docs[0];
  const classData = classDoc.data() as Omit<TeacherClass, "id">;

  const studentRef = doc(db, "users", params.studentId);

  await runTransaction(db, async (transaction) => {
    const studentSnap = await transaction.get(studentRef);

    if (!studentSnap.exists()) {
      throw new Error("Öğrenci profili bulunamadı.");
    }

    const student = studentSnap.data() as UserProfile;

    if (student.role !== "student") {
      throw new Error("Sadece öğrenci hesapları sınıfa katılabilir.");
    }

    const classStudentRef = doc(
      db,
      "classes",
      classDoc.id,
      "students",
      params.studentId,
    );

    const existingClassStudentSnap = await transaction.get(classStudentRef);

    if (
      existingClassStudentSnap.exists() &&
      existingClassStudentSnap.data().status === "active"
    ) {
      throw new Error("Bu sınıfa zaten katıldın.");
    }
    const studentClassRef = doc(
      db,
      "users",
      params.studentId,
      "classes",
      classDoc.id,
    );

    const currentClassSnap = await transaction.get(classDoc.ref);
    if (!currentClassSnap.exists() || currentClassSnap.data().status !== "active") {
      throw new Error("Bu sınıf artık aktif değil.");
    }
    const now = serverTimestamp();

    const classStudentData: ClassStudent = {
      studentId: params.studentId,
      studentCode: student.studentCode,
      displayName: student.displayName,
      name: student.name,
      surname: student.surname,
      profileImageId: student.profileImageId,
      status: "active",
    };

    transaction.set(
      classStudentRef,
      {
        ...classStudentData,
        joinedAt: now,
      },
      { merge: true },
    );

    transaction.set(
      studentClassRef,
      {
        classId: classDoc.id,
        teacherId: classData.teacherId,
        className: classData.name,
        joinCode: classData.joinCode,
        status: "active",
        classStatus: classData.status ?? "active",
        joinedAt: now,
      },
      { merge: true },
    );
    transaction.update(classDoc.ref, {
      studentCount: increment(1),
      updatedAt: now,
    });
  });

  return {
    classId: classDoc.id,
    teacherId: classData.teacherId,
    className: classData.name,
    joinCode: classData.joinCode,
    status: "active",
    classStatus: classData.status ?? "active",
  } as StudentClass;
}

export async function removeStudentFromClass(params: {
  teacherId: string;
  classId: string;
  studentId: string;
}) {
  const classRef = doc(db, "classes", params.classId);
  const memberRef = doc(db, "classes", params.classId, "students", params.studentId);
  const studentClassRef = doc(db, "users", params.studentId, "classes", params.classId);

  await runTransaction(db, async (transaction) => {
    const classSnap = await transaction.get(classRef);
    const memberSnap = await transaction.get(memberRef);

    if (!classSnap.exists() || classSnap.data().teacherId !== params.teacherId) {
      throw new Error("Bu sınıfta işlem yapma yetkin yok.");
    }
    if (classSnap.data().status !== "active") {
      throw new Error("Bu sınıf artık aktif değil.");
    }
    // Retrying the same removal must not decrement the counter twice.
    if (!memberSnap.exists() || memberSnap.data().status !== "active") return;

    transaction.update(memberRef, { status: "removed" });
    transaction.update(studentClassRef, { status: "removed" });
    transaction.update(classRef, {
      studentCount: Math.max(0, (classSnap.data().studentCount ?? 0) - 1),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function deleteClass(params: {
  teacherId: string;
  classId: string;
}) {
  const classRef = doc(db, "classes", params.classId);
  const classSnap = await getDoc(classRef);

  if (!classSnap.exists()) {
    throw new Error("Sınıf bulunamadı.");
  }

  const classData = classSnap.data();

  if (classData.teacherId !== params.teacherId) {
    throw new Error("Bu sınıfı silme yetkin yok.");
  }

  const studentsSnapshot = await getDocs(
    query(
      collection(db, "classes", params.classId, "students"),
      where("status", "==", "active"),
    ),
  );

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(classRef, {
    status: "archived",
    updatedAt: now,
    archivedAt: now,
  });

  studentsSnapshot.docs.forEach((studentDoc) => {
    const studentId = studentDoc.id;

    const studentClassRef = doc(
      db,
      "users",
      studentId,
      "classes",
      params.classId,
    );

    batch.set(
      studentClassRef,
      {
        classStatus: "archived",
      },
      { merge: true },
    );
  });

  await batch.commit();
}
