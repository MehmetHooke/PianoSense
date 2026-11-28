import { InsightsContent } from "@/src/components/insights/InsightsContent";
import { useAppAlert } from "@/src/hooks/useAppAlert";
import { useUserProfile } from "@/src/hooks/useUserProfile";
import { listenStudentFollowStatus, unfollowStudent } from "@/src/services/teacherStudentService";
import { useAppTheme } from "@/src/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

export default function TeacherStudentDetailScreen() {
    const { colors } = useAppTheme();
    const { user, profile } = useUserProfile();
    const { showAlert } = useAppAlert();
    const params = useLocalSearchParams<{
        studentId?: string;
        name?: string;
        surname?: string;
        displayName?: string;
        studentCode?: string;
    }>();

    const [refreshing, setRefreshing] = useState(false);
    const [refreshToken, setRefreshToken] = useState(0);
    const [followStatus, setFollowStatus] = useState<{
        teacherId: string;
        studentId: string;
        active: boolean;
    } | null>(null);
    const [isUnfollowing, setIsUnfollowing] = useState(false);
    const unfollowInProgress = useRef(false);

    const studentId = Array.isArray(params.studentId)
        ? params.studentId[0]
        : params.studentId;

    const name = Array.isArray(params.name) ? params.name[0] : params.name;
    const surname = Array.isArray(params.surname)
        ? params.surname[0]
        : params.surname;
    const displayName = Array.isArray(params.displayName)
        ? params.displayName[0]
        : params.displayName;
    const studentCode = Array.isArray(params.studentCode)
        ? params.studentCode[0]
        : params.studentCode;

    const studentFullName =
        `${name ?? ""} ${surname ?? ""}`.trim() ||
        displayName ||
        "Öğrenci Detayı";

    const isFollowing = followStatus?.teacherId === user?.uid
        && followStatus?.studentId === studentId
        && followStatus?.active === true;

    useEffect(() => {
        if (!user?.uid || profile?.role !== "teacher" || !studentId) return;

        const teacherId = user.uid;
        return listenStudentFollowStatus(
            teacherId,
            studentId,
            (active) => setFollowStatus({ teacherId, studentId, active }),
            () => {
                setFollowStatus(null);
                showAlert({
                    type: "error",
                    title: "Takip bilgisi yüklenemedi",
                    message: "Lütfen bağlantını kontrol edip sayfayı tekrar aç.",
                });
            },
        );
    }, [user?.uid, profile?.role, studentId, showAlert]);

    async function handleUnfollow() {
        if (!user?.uid || profile?.role !== "teacher" || !studentId || !isFollowing || unfollowInProgress.current) return;

        unfollowInProgress.current = true;
        setIsUnfollowing(true);
        try {
            await unfollowStudent({ teacherId: user.uid, studentId });
            router.replace("/(teacher)/students");
            showAlert({
                type: "success",
                title: "Takipten çıkıldı",
                message: `${studentFullName} artık takip listende görünmeyecek.`,
            });
        } catch {
            showAlert({
                type: "error",
                title: "Takipten çıkılamadı",
                message: "İşlem tamamlanamadı. Lütfen tekrar dene.",
            });
        } finally {
            unfollowInProgress.current = false;
            setIsUnfollowing(false);
        }
    }

    function requestUnfollow() {
        if (unfollowInProgress.current) return;

        showAlert({
            type: "warning",
            title: "Takipten çıkılsın mı?",
            message: `${studentFullName} takip listenden kaldırılacak. Öğrenci sınıflarında kalmaya devam edecek. Öğrenci koduyla tekrar takibe alabilirsin.`,
            primaryActionLabel: "Takipten çık",
            onPrimaryAction: () => { void handleUnfollow(); },
        });
    }

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        setRefreshToken((value) => value + 1);
    }, []);

    const handleRefreshEnd = useCallback(() => {
        setRefreshing(false);
    }, []);

    return (
        <ScrollView
            style={{
                flex: 1,
                backgroundColor: colors.background,
            }}
            contentContainerStyle={{
                paddingHorizontal: 18,
                paddingTop: 80,
                paddingBottom: 120,
            }}
            showsVerticalScrollIndicator={false}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
        >
            <View
                style={{
                    marginBottom: 18,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                }}
            >
                <Pressable
                    onPress={() => router.back()}
                    style={{
                        width: 42,
                        height: 42,
                        borderRadius: 16,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                    }}
                >
                    <Ionicons name="chevron-back" size={22} color={colors.text} />
                </Pressable>

                <View style={{ flex: 1 }}>
                    <Text
                        style={{
                            color: colors.text,
                            fontSize: 27,

                            fontWeight: "900",
                            letterSpacing: -0.8,
                        }}
                        numberOfLines={1}
                    >
                        {studentFullName}
                    </Text>

                    <Text
                        style={{
                            color: colors.mutedText,
                            fontSize: 14,
                            fontWeight: "600",
                            lineHeight: 21,
                            marginTop: 3,
                        }}
                        numberOfLines={1}
                    >
                        {studentCode
                            ? `${studentCode} kodlu öğrencinin analiz geçmişi`
                            : "Öğrencinin analiz geçmişi ve gelişim özeti"}
                    </Text>
                </View>
            </View>

            {user && profile?.role === "teacher" && (isFollowing || isUnfollowing) ? (
                <View style={{ alignItems: "flex-end", marginBottom: 18 }}>
                    <Pressable
                        onPress={requestUnfollow}
                        disabled={isUnfollowing}
                        accessibilityRole="button"
                        accessibilityLabel="Öğrenciyi takipten çık"
                        accessibilityState={{ disabled: isUnfollowing, busy: isUnfollowing }}
                        style={({ pressed }) => ({
                            minHeight: 44,
                            paddingHorizontal: 16,
                            paddingVertical: 10,
                            borderRadius: 16,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            backgroundColor: colors.dangerSoft,
                            borderWidth: 1,
                            borderColor: colors.dangerSoft,
                            opacity: isUnfollowing ? 0.65 : pressed ? 0.8 : 1,
                        })}
                    >
                        {isUnfollowing ? (
                            <ActivityIndicator size="small" color={colors.dangerForeground} />
                        ) : null}
                        <Text style={{ color: colors.dangerForeground, fontSize: 14, fontWeight: "800" }}>
                            {isUnfollowing ? "Takipten çıkılıyor…" : "Takipten çık"}
                        </Text>
                    </Pressable>
                </View>
            ) : null}

            {studentId ? (
                <InsightsContent
                    targetUserId={studentId}
                    mode="teacher"
                    refreshToken={refreshToken}
                    onRefreshEnd={handleRefreshEnd}
                />
            ) : (
                <View
                    style={{
                        backgroundColor: colors.card,
                        borderRadius: 26,
                        padding: 20,
                        borderWidth: 1,
                        borderColor: colors.border,
                    }}
                >
                    <Text
                        style={{
                            color: colors.text,
                            fontSize: 18,
                            fontWeight: "900",
                        }}
                    >
                        Öğrenci bulunamadı
                    </Text>

                    <Text
                        style={{
                            marginTop: 8,
                            color: colors.mutedText,
                            fontSize: 14,
                            fontWeight: "600",
                            lineHeight: 20,
                        }}
                    >
                        Öğrenci bilgisi eksik geldi. Lütfen tekrar dene.
                    </Text>
                </View>
            )}
        </ScrollView>
    );
}
