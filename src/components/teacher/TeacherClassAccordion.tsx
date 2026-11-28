// src\components\teacher\TeacherClassAccordion.tsx
import {
  DEFAULT_PROFILE_IMAGE_ID,
  getProfileImageSource,
} from "@/src/constants/profileImages";
import {
  listenClassStudents,
} from "@/src/services/classroomService";
import type { ClassStudent, TeacherClass } from "@/src/types/classroom";
import { alpha } from "@/src/utils/color";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

type Props = {
  classItem: TeacherClass;
  expanded: boolean;
  onPress: () => void;
  onCopyJoinCode: (joinCode: string) => void;
  onOpenStudent: (student: ClassStudent) => void;
  onDeleteClass: (classItem: TeacherClass) => void;
  onRemoveStudent: (classItem: TeacherClass, student: ClassStudent) => void;
  removingStudentId?: string;
  isDeleting?: boolean;
  colors: any;
};
export const teacherClassAccordionTransition = LinearTransition.springify()
  .damping(45)
  .stiffness(200);

export function TeacherClassAccordion({
  classItem,
  expanded,
  onPress,
  onCopyJoinCode,
  onOpenStudent,
  onDeleteClass,
  onRemoveStudent,
  removingStudentId,
  isDeleting = false,
  colors,
}: Props) {
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [studentsError, setStudentsError] = useState("");

  useEffect(() => {
    if (!expanded) return;

    const unsubscribe = listenClassStudents(
      classItem.id,
      setStudents,
      (error) => {
        console.log("CLASS STUDENTS LISTEN ERROR:", error);
        setStudentsError("Öğrenciler yüklenemedi.");
      },
    );

    return unsubscribe;
  }, [expanded, classItem.id]);

  const studentCount = classItem.studentCount ?? students.length ?? 0;

  return (
    <Animated.View
      layout={teacherClassAccordionTransition}
      style={{
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 16,
        borderWidth: 1,
        borderColor: expanded ? alpha(colors.primary, 0.22) : colors.softBorder,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.88 : 1,
        })}
      >
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 18,
            backgroundColor: colors.primarySoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons
            name="people-outline"
            size={23}
            color={colors.primary}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: 17,
              fontWeight: "900",
            }}
            numberOfLines={1}
          >
            {classItem.name}
          </Text>

          <Text
            style={{
              marginTop: 4,
              color: colors.mutedText,
              fontSize: 13,
              fontWeight: "700",
            }}
            numberOfLines={1}
          >
            {studentCount} öğrenci
          </Text>
        </View>

        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 12,
            backgroundColor: expanded
              ? colors.primarySoft
              : colors.elevatedCard,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={17}
            color={expanded ? colors.primary : colors.mutedText}
          />
        </View>
      </Pressable>

      {expanded ? (
        <Animated.View
          layout={teacherClassAccordionTransition}
          style={{
            marginTop: 15,
            paddingTop: 15,
            borderTopWidth: 1,
            borderTopColor: colors.softBorder,
          }}
        >
          <Pressable
            onPress={() => onCopyJoinCode(classItem.joinCode)}
            style={({ pressed }) => ({
              backgroundColor: colors.card,
              borderRadius: 18,
              paddingVertical: 13,
              paddingHorizontal: 14,
              borderWidth: 1,
              borderColor: alpha(colors.primary, 0.18),
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: pressed ? 0.84 : 1,
              transform: [{ scale: pressed ? 0.99 : 1 }],
            })}
          >
            <View>
              <Text
                style={{
                  color: colors.subtleText,
                  fontSize: 11,
                  fontWeight: "900",
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                }}
              >
                Katılım Kodu
              </Text>

              <Text
                style={{
                  color: colors.text,
                  fontSize: 24,
                  fontWeight: "900",
                  letterSpacing: 3,
                  marginTop: 2,
                }}
              >
                {classItem.joinCode}
              </Text>
            </View>

            <Ionicons
              name="copy-outline"
              size={20}
              color={colors.primary}
            />
          </Pressable>

          <Pressable
            onPress={() => onDeleteClass(classItem)}
            disabled={isDeleting}
            style={({ pressed }) => ({
              marginTop: 12,
              backgroundColor: alpha(colors.danger ?? "#EF4444", 0.1),
              borderRadius: 18,
              paddingVertical: 13,
              paddingHorizontal: 14,
              borderWidth: 1,
              borderColor: alpha(colors.danger ?? "#EF4444", 0.2),
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: pressed || isDeleting ? 0.72 : 1,
            })}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.danger ?? "#EF4444",
                  fontSize: 14,
                  fontWeight: "900",
                }}
              >
                Sınıfı sil
              </Text>

              <Text
                style={{
                  marginTop: 3,
                  color: colors.mutedText,
                  fontSize: 12,
                  fontWeight: "600",
                  lineHeight: 17,
                }}
              >
                Bu sınıf öğretmen panelinden kaldırılır.
              </Text>
            </View>

            {isDeleting ? (
              <ActivityIndicator color={colors.danger ?? "#EF4444"} />
            ) : (
              <Ionicons
                name="trash-outline"
                size={20}
                color={colors.danger ?? "#EF4444"}
              />
            )}
          </Pressable>

          <View style={{ marginTop: 16 }}>
            <Text
              style={{
                color: colors.text,
                fontSize: 14,
                fontWeight: "900",
              }}
            >
              Öğrenciler
            </Text>

            {studentsError ? (
              <Text
                style={{
                  marginTop: 8,
                  color: colors.danger ?? colors.text,
                  fontSize: 13,
                  fontWeight: "700",
                }}
              >
                {studentsError}
              </Text>
            ) : students.length === 0 ? (
              <Text
                style={{
                  marginTop: 8,
                  color: colors.mutedText,
                  fontSize: 13,
                  fontWeight: "600",
                  lineHeight: 19,
                }}
              >
                Bu sınıfa henüz öğrenci katılmadı.
              </Text>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                {students.map((student) => {
                  const fullName =
                    `${student.name ?? ""} ${student.surname ?? ""}`.trim() ||
                    student.displayName ||
                    "İsimsiz Öğrenci";

                  const profileImageSource = getProfileImageSource(
                    student.profileImageId ?? DEFAULT_PROFILE_IMAGE_ID,
                  );

                  return (
                    <View
                      key={student.studentId}
                      style={{
                        backgroundColor: colors.card,
                        borderRadius: 16,
                        padding: 12,
                        borderWidth: 1,
                        borderColor: colors.softBorder,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <Pressable
                        onPress={() => onOpenStudent(student)}
                        accessibilityRole="button"
                        accessibilityLabel={`${fullName}, öğrenci detayını aç`}
                        style={({ pressed }) => ({
                          flex: 1,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                          opacity: pressed ? 0.82 : 1,
                        })}
                      >
                        <View
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 15,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.softBorder,
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                          }}
                        >
                          <Image
                            source={profileImageSource}
                            style={{
                              width: 42,
                              height: 42,
                            }}

                          />
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: colors.text,
                              fontSize: 14,
                              fontWeight: "900",
                            }}
                            numberOfLines={1}
                          >
                            {fullName}
                          </Text>

                          <Text
                            style={{
                              color: colors.mutedText,
                              fontSize: 12,
                              fontWeight: "700",
                              marginTop: 2,
                            }}
                            numberOfLines={1}
                          >
                            Kod: {student.studentCode}
                          </Text>
                        </View>

                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={colors.subtleText}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => onRemoveStudent(classItem, student)}
                        disabled={!!removingStudentId || isDeleting}
                        accessibilityRole="button"
                        accessibilityLabel={`${fullName}, öğrenciyi sınıftan çıkar`}
                        accessibilityState={{
                          disabled: !!removingStudentId || isDeleting,
                          busy: removingStudentId === student.studentId,
                        }}
                        style={({ pressed }) => ({
                          width: 44,
                          height: 44,
                          borderRadius: 14,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: colors.dangerSoft,
                          opacity: pressed || removingStudentId || isDeleting ? 0.65 : 1,
                        })}
                      >
                        {removingStudentId === student.studentId ? (
                          <ActivityIndicator size="small" color={colors.danger} />
                        ) : (
                          <Ionicons name="exit-outline" size={21} color={colors.danger} />
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
