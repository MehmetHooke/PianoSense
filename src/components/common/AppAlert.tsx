import type { AppAlertPayload, AppAlertType } from "@/src/context/AppAlertContext";
import type { AppColors } from "@/src/theme/colors";
import { useAppTheme } from "@/src/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  alert: (AppAlertPayload & { id: number }) | null;
  visible: boolean;
  onDismiss: () => void;
  onHidden: () => void;
  blurTarget: RefObject<View | null>;
};

type AlertTypeMeta = {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  softBackground: string;
  foreground: string;
};

function getTypeMeta(type: AppAlertType, colors: AppColors): AlertTypeMeta {
  switch (type) {
    case "success":
      return {
        icon: "checkmark-circle",
        accent: colors.success,
        softBackground: colors.successSoft,
        foreground: colors.successForeground,
      };

    case "error":
      return {
        icon: "close-circle",
        accent: colors.danger,
        softBackground: colors.dangerSoft,
        foreground: colors.dangerForeground,
      };

    case "warning":
      return {
        icon: "warning",
        accent: colors.warning,
        softBackground: colors.warningSoft,
        foreground: colors.warningForeground,
      };

    case "info":
    default:
      return {
        icon: "information-circle",
        accent: colors.info,
        softBackground: colors.infoSoft,
        foreground: colors.infoForeground,
      };
  }
}

export function AppAlert({ alert, visible, onDismiss, onHidden, blurTarget }: Props) {
  const { colors, theme } = useAppTheme();
  const insets = useSafeAreaInsets();

  const opacity = useAnimatedValue(0);
  const translateY = useAnimatedValue(-18);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDark = theme === "dark";

  useEffect(() => {
    if (!alert) return;

    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onDismiss();
      return true;
    });

    return () => subscription.remove();
  }, [alert, onDismiss]);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!alert) {
      return;
    }

    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }

    if (visible) {
      opacity.setValue(0);
      translateY.setValue(-18);

      const animation = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      animation.start();

      return () => animation.stop();
    }

    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: -12,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => {
      if (!finished) {
        return;
      }

      hideTimeoutRef.current = setTimeout(() => {
        onHidden();
      }, 10);
    });

    return () => {
      animation.stop();
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
    };
  }, [alert, visible, onHidden, opacity, translateY]);

  const typeMeta = useMemo(
    () => (alert ? getTypeMeta(alert.type, colors) : null),
    [alert, colors]
  );

  if (!alert || !typeMeta) {
    return null;
  }

  const hasPrimaryAction = !!(
    alert.primaryActionLabel && alert.onPrimaryAction
  );

  return (
    <Animated.View
      accessibilityViewIsModal
      onAccessibilityEscape={onDismiss}
      style={[
        StyleSheet.absoluteFill,
        { opacity, zIndex: 9999, elevation: 9999 },
      ]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurView"
          intensity={45}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: isDark ? "rgba(0, 0, 0, 0.58)" : "rgba(0, 0, 0, 0.38)" },
          ]}
        />
      </View>
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 12,
          transform: [{ translateY }],
        }}
      >
        <View
          accessibilityRole="alert"
          style={{
            backgroundColor: colors.card,
            borderColor: colors.softBorder,
            borderWidth: 1,
            borderRadius: 22,
            padding: 14,
            shadowColor: colors.shadow,
            shadowOpacity: isDark ? 0.9 : 1,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 10 },
            elevation: 14,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 12,
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: typeMeta.softBackground,
              }}
            >
              <Ionicons
                name={typeMeta.icon}
                size={23}
                color={typeMeta.accent}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.text,
                  fontSize: 15,
                  fontWeight: "900",
                }}
              >
                {alert.title}
              </Text>

              {alert.message ? (
                <Text
                  style={{
                    color: colors.mutedText,
                    fontSize: 13,
                    lineHeight: 19,
                    fontWeight: "600",
                    marginTop: 3,
                  }}
                >
                  {alert.message}
                </Text>
              ) : null}

              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "flex-end",
                  alignItems: "center",
                  gap: 10,
                  marginTop: hasPrimaryAction ? 12 : 6,
                }}
              >
                {hasPrimaryAction ? (
                  <Pressable
                    onPress={() => {
                      onDismiss();
                      alert.onPrimaryAction?.();
                    }}
                    accessibilityRole="button"
                    style={{
                      backgroundColor: typeMeta.accent,
                      borderRadius: 999,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.primaryForeground,
                        fontSize: 13,
                        fontWeight: "900",
                      }}
                    >
                      {alert.primaryActionLabel}
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={onDismiss}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Text
                    style={{
                      color: typeMeta.accent,
                      fontSize: 13,
                      fontWeight: "900",
                    }}
                  >
                    Kapat
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
