import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  realtimeService,
  RealtimeEventPayload,
} from '../services/realtimeService';
import {showWebNotification, requestNotificationPermission} from '../services/pushNotificationService';
import {navigateSafely} from '../navigation/navigationRef';
import {soundService} from '../services/soundService';

interface ActiveNotification {
  id: string;
  title: string;
  message: string;
  orderId?: string;
  role?: string | null;
  timestamp: number;
}

interface NotificationBannerProps {
  accessToken?: string | null;
  profileId?: string | null;
  role?: string | null;
}

export default function NotificationBanner({
  accessToken,
  profileId,
  role,
}: NotificationBannerProps) {
  const [activeNotif, setActiveNotif] = useState<ActiveNotification | null>(null);
  const slideAnim = useRef(new Animated.Value(-120)).current;
  const dismissTimerRef = useRef<any>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());

  // On web, request browser Notification permission on mount if supported
  useEffect(() => {
    if (Platform.OS === 'web') {
      requestNotificationPermission().catch(() => {});
    }
  }, []);

  const dismiss = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (Animated?.timing) {
      try {
        Animated.timing(slideAnim, {
          toValue: -120,
          duration: 200,
          useNativeDriver: false,
        }).start(() => {
          setActiveNotif(null);
        });
      } catch {
        setActiveNotif(null);
      }
    } else {
      setActiveNotif(null);
    }
  }, [slideAnim]);

  const presentNotification = useCallback(
    (notif: ActiveNotification) => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }

      setActiveNotif(notif);

      // Web HTML5 Notification
      if (Platform.OS === 'web') {
        showWebNotification(notif.title, {
          body: notif.message,
          data: {orderId: notif.orderId},
        });
      }

      // Play audio chime
      soundService.playNotificationSound({
        id: notif.id,
        eventType: 'NOTIFICATION_CREATED',
        orderId: notif.orderId,
      });

      // Animate banner slide down safely
      if (Animated?.spring) {
        try {
          Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: false,
            friction: 8,
            tension: 40,
          }).start();
        } catch {}
      }

      // Auto dismiss after 5.5 seconds
      dismissTimerRef.current = setTimeout(() => {
        dismiss();
      }, 5500);
    },
    [dismiss, slideAnim],
  );

  const handleIncomingRealtimeEvent = useCallback(
    (event: RealtimeEventPayload) => {
      if (!event) return;

      const eventType = event.eventType;
      const rawNotif =
        event.notification ||
        (event.data && (event.data.notification || event.data)) ||
        (event as any);

      let title = '';
      let message = '';
      let orderId = event.orderId || event.data?.order_id || rawNotif?.order_id;
      const notifId =
        event.eventId ||
        rawNotif?.id ||
        event.entityId ||
        `${eventType}_${orderId || Date.now()}`;

      if (seenIdsRef.current.has(notifId)) {
        return;
      }
      seenIdsRef.current.add(notifId);
      if (seenIdsRef.current.size > 200) {
        const first = seenIdsRef.current.values().next().value;
        if (first) seenIdsRef.current.delete(first);
      }

      // Extract intended recipient profile ID if present
      const recipientProfileId =
        rawNotif?.profile_id ||
        rawNotif?.recipientId ||
        (event as any)?.profileId ||
        (event as any)?.recipientId ||
        event.data?.profileId ||
        event.data?.profile_id;

      // STRICT OWNERSHIP ISOLATION:
      // If a notification specifies an intended profile ID, verify it matches the current user.
      // Never present another user's private notification!
      if (recipientProfileId && profileId && recipientProfileId !== profileId) {
        return;
      }

      if (rawNotif && (rawNotif.title || rawNotif.body || rawNotif.message)) {
        title = rawNotif.title || 'Bright & White';
        message = rawNotif.body || rawNotif.message || '';
      } else if (eventType === 'DRIVER_ARRIVED_AT_FACILITY' && (role === 'facility_employee' || role === 'manager' || role === 'facility_operator')) {
        title = 'Driver Arrived at Facility';
        message = event.orderNumber
          ? `Driver arrived at facility for order #${event.orderNumber}. Ready for intake.`
          : 'Driver has arrived at the facility with garments awaiting intake.';
      } else if (eventType === 'JOB_AVAILABLE' && role === 'driver') {
        title = 'New Delivery Job Available';
        message = event.orderNumber
          ? `New job for order #${event.orderNumber} is available to accept.`
          : 'A new job is ready for pickup or delivery.';
      }

      if (title && message) {
        presentNotification({
          id: notifId,
          title,
          message,
          orderId,
          role,
          timestamp: Date.now(),
        });
      }
    },
    [presentNotification, profileId, role],
  );

  // Subscribe to real-time notification events with strict recipient isolation
  useEffect(() => {
    let isMounted = true;
    const unsubList: Array<() => void> = [];

    const registerChannels = async () => {
      const channels = [
        'NOTIFICATION_CREATED',
        'notification.created',
      ];
      if (profileId) {
        channels.push(`user:${profileId}`, `customer:${profileId}`);
      }
      if (role === 'driver') {
        if (profileId) channels.push(`driver:${profileId}`);
        channels.push('jobs:drivers', 'driver:available');
      } else if (role === 'facility_employee' || role === 'manager' || role === 'facility_operator') {
        channels.push('facility:all');
      }

      for (const ch of channels) {
        try {
          const unsub = await realtimeService.subscribeToChannel(
            ch,
            handleIncomingRealtimeEvent,
            accessToken || undefined,
          );
          if (isMounted) {
            unsubList.push(unsub);
          } else {
            unsub();
          }
        } catch {}
      }
    };

    registerChannels();

    return () => {
      isMounted = false;
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      unsubList.forEach(u => {
        try {
          u();
        } catch {}
      });
    };
  }, [accessToken, profileId, role, handleIncomingRealtimeEvent]);

  const handlePressBanner = () => {
    if (!activeNotif) return;
    const {orderId: notifOrderId, role: notifRole} = activeNotif;
    dismiss();

    if (notifRole === 'driver') {
      navigateSafely('DriverNotifications');
    } else if (notifRole === 'facility_employee' || notifRole === 'manager') {
      navigateSafely('FacilityDashboard');
    } else {
      if (notifOrderId) {
        navigateSafely('OrderDetails', {orderId: notifOrderId});
      } else {
        navigateSafely('Notifications');
      }
    }
  };

  if (!activeNotif) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{translateY: slideAnim}],
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <TouchableOpacity
        activeOpacity={0.92}
        style={styles.card}
        onPress={handlePressBanner}
      >
        <View style={styles.iconCircle}>
          <Text style={styles.iconEmoji}>🔔</Text>
        </View>
        <View style={styles.textContainer}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>
              {activeNotif.title}
            </Text>
            <Text style={styles.timeText}>Just now</Text>
          </View>
          <Text style={styles.message} numberOfLines={2}>
            {activeNotif.message}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification banner"
          style={styles.closeButton}
          onPress={dismiss}
          hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        >
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 16 : 48,
    left: 16,
    right: 16,
    maxWidth: 520,
    alignSelf: 'center',
    zIndex: 999999,
    ...(Platform.OS === 'web'
      ? {
          position: 'fixed' as any,
          left: 0,
          right: 0,
          marginHorizontal: 'auto' as any,
        }
      : {}),
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconEmoji: {
    fontSize: 16,
  },
  textContainer: {
    flex: 1,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    flex: 1,
    marginRight: 8,
  },
  timeText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500',
  },
  message: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 16,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
});
