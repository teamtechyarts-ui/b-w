import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useSafeFocusEffect} from '../hooks/useSafeFocusEffect';
import NativeQrScannerButton from '../components/NativeQrScannerButton';
import AppIcon from '../components/AppIcon';
import {
  DriverDashboard,
  DriverJob,
  bulkFacilityHandover,
  claimDriverJob,
  formatDriverAddress,
  getDriverDashboard,
  lookupDriverOrder,
} from '../services/driverAssignmentsApi';
import {
  DriverProfile,
  getDriverProfile,
  setDriverAvailability,
} from '../services/driverProfileApi';
import {useDriverRealtime} from '../hooks/useRealtime';
import {RealtimeEventPayload} from '../services/realtimeService';

type Props = {
  accessToken: string;
  onJob: (id: string) => void;
  onNotifications: () => void;
  unreadNotificationCount?: number;
  onProfile: () => void;
  onLogout: () => Promise<void>;
};

const readable = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());

const actionLabel = (job: DriverJob) =>
  job.assignmentStatus === 'assigned'
    ? 'Review assignment'
    : job.assignmentStatus === 'accepted'
    ? 'Start route'
    : job.assignmentStatus === 'en_route'
    ? 'Navigate'
    : 'Continue handoff';

function dialCustomerPhone(rawPhone?: string | null) {
  const dialPhone = (rawPhone ?? '').replace(/[^\d+]/g, '');
  if (!dialPhone) return;
  const telUrl = `tel:${dialPhone}`;
  Linking.openURL(telUrl).catch(() => {
    if (Platform.OS === 'web' && (globalThis as any)?.window?.location) {
      (globalThis as any).window.location.href = telUrl;
    }
  });
}

function AvailableJobQueue({
  title,
  type,
  jobs,
  claimingId,
  onClaim,
}: {
  title: string;
  type: 'pickup' | 'delivery';
  jobs: DriverJob[];
  claimingId: string | null;
  onClaim: (orderId: string, type: 'pickup' | 'delivery') => void;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.heading}>{title}</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{jobs.length}</Text>
        </View>
      </View>
      {jobs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No available {type}s</Text>
          <Text style={styles.muted}>Open {type} jobs will appear here when ready.</Text>
        </View>
      ) : (
        jobs.map(job => {
          const isClaiming = claimingId === job.orderId;
          return (
            <View key={`avail-${job.id}`} style={[styles.card, styles.availableCard]}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.badge,
                    type === 'pickup' ? styles.pickupBadge : styles.deliveryBadge,
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {type === 'pickup' ? 'AVAILABLE PICKUP' : 'AVAILABLE DELIVERY'}
                  </Text>
                </View>
                <Text style={styles.availableTag}>Open to Claim</Text>
              </View>
              <Text style={styles.orderId}>Order ID: {job.orderNumber}</Text>
              <Text style={styles.meta}>
                Facility: {job.facility?.name ?? 'Facility unavailable'}
              </Text>
              <Text style={styles.address}>{formatDriverAddress(job.address)}</Text>
              {type === 'pickup' && job.pickupScheduledAt ? (
                <Text style={styles.meta}>
                  Scheduled: {new Date(job.pickupScheduledAt).toLocaleString()}{' '}
                  {job.pickupSlotLabel ?? ''}
                </Text>
              ) : null}
              {(() => {
                const contactName = job.customerName ?? job.customer?.name ?? null;
                const contactPhone = job.customerPhone ?? job.customer?.phone ?? null;
                const dialPhone = contactPhone ? contactPhone.replace(/[^\d+]/g, '') : '';
                return (
                  <View style={styles.customerContactRow}>
                    <View style={{flex: 1}}>
                      <Text style={styles.meta}>
                        Customer: {contactName || 'Customer'}
                      </Text>
                      {dialPhone ? (
                        <TouchableOpacity
                          accessibilityRole="link"
                          accessibilityLabel={`Call ${contactName || 'customer'} at ${contactPhone}`}
                          onPress={() => dialCustomerPhone(contactPhone)}>
                          <Text style={styles.customerPhoneLink}>{contactPhone}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.customerPhoneText}>Phone unavailable</Text>
                      )}
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${contactName || 'customer'}`}
                      disabled={!dialPhone}
                      style={[
                        styles.callCustomerButton,
                        !dialPhone && styles.callCustomerButtonDisabled,
                      ]}
                      onPress={() => dialCustomerPhone(contactPhone)}>
                      <Text style={styles.callCustomerText}>Call</Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Accept ${type} for order ${job.orderNumber}`}
                disabled={isClaiming}
                style={[styles.claimButton, isClaiming && styles.claimButtonDisabled]}
                onPress={() => onClaim(job.orderId, type)}
              >
                {isClaiming ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.claimButtonText}>
                    Accept {type === 'pickup' ? 'Pickup' : 'Delivery'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })
      )}
    </View>
  );
}

function JobQueue({
  title,
  jobs,
  onJob,
}: {
  title: string;
  jobs: DriverJob[];
  onJob: (id: string) => void;
}) {
  const activeJobs = jobs.filter(job => job.assignmentStatus !== 'completed');
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{title}</Text>
      {activeJobs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>All clear</Text>
          <Text style={styles.muted}>No {title.toLowerCase()} assigned.</Text>
        </View>
      ) : (
        activeJobs.map((job, index) => {
          const stopNumber = job.stopSequence ?? index + 1;
          const pincode = job.pincode ?? job.address?.postal_code ?? null;
          const isCollectedPickup =
            job.type === 'pickup' &&
            ['picked_up', 'in_transit_to_facility'].includes(job.orderStatus);
          return (
            <View key={job.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.badgeRow}>
                  <View style={styles.stopBadge}>
                    <Text style={styles.stopBadgeText}>Stop {stopNumber}</Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      job.type === 'pickup' ? styles.pickupBadge : styles.deliveryBadge,
                    ]}
                  >
                    <Text style={styles.badgeText}>
                      {job.type === 'pickup' ? 'PICKUP' : 'DELIVERY'}
                    </Text>
                  </View>
                  {pincode ? (
                    <View style={styles.pincodeBadge}>
                      <Text style={styles.pincodeBadgeText}>{pincode}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.status}>
                  {isCollectedPickup ? 'Picked Up • In Custody' : readable(job.assignmentStatus)}
                </Text>
              </View>
              <Text style={styles.orderId}>Order ID: {job.orderNumber}</Text>
            <Text style={styles.meta}>
              Facility: {job.facility?.name ?? 'Facility unavailable'}
            </Text>
            <Text style={styles.address}>{formatDriverAddress(job.address)}</Text>
            {job.type === 'pickup' && job.pickupScheduledAt ? (
              <Text style={styles.meta}>
                {new Date(job.pickupScheduledAt).toLocaleString()}{' '}
                {job.pickupSlotLabel ?? ''}
              </Text>
            ) : null}
            <Text style={styles.meta}>
              Assigned {new Date(job.assignedAt).toLocaleString()}
            </Text>
            {(() => {
              const contactName = job.customerName ?? job.customer?.name ?? null;
              const contactPhone = job.customerPhone ?? job.customer?.phone ?? null;
              const dialPhone = contactPhone ? contactPhone.replace(/[^\d+]/g, '') : '';
              return (
                <View style={styles.customerContactRow}>
                  <View style={{flex: 1}}>
                    <Text style={styles.meta}>
                      Customer: {contactName || 'Customer'}
                    </Text>
                    {dialPhone ? (
                      <TouchableOpacity
                        accessibilityRole="link"
                        accessibilityLabel={`Call ${contactName || 'customer'} at ${contactPhone}`}
                        onPress={() => dialCustomerPhone(contactPhone)}>
                        <Text style={styles.customerPhoneLink}>{contactPhone}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.customerPhoneText}>Phone unavailable</Text>
                    )}
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${contactName || 'customer'}`}
                    disabled={!dialPhone}
                    style={[
                      styles.callCustomerButton,
                      !dialPhone && styles.callCustomerButtonDisabled,
                    ]}
                    onPress={() => dialCustomerPhone(contactPhone)}>
                    <Text style={styles.callCustomerText}>Call Customer</Text>
                  </TouchableOpacity>
                </View>
              );
            })()}
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={() => onJob(job.id)}
            >
              <Text style={styles.primaryText}>{actionLabel(job)} →</Text>
            </TouchableOpacity>
            </View>
          );
        })
      )}
    </View>
  );
}

export default function DriverDashboardScreen({
  accessToken,
  onJob,
  onNotifications,
  unreadNotificationCount,
  onProfile,
  onLogout,
}: Props) {
  const [dashboard, setDashboard] = useState<DriverDashboard | null>(null);
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState('');
  const [handingOver, setHandingOver] = useState(false);
  const [handoverBanner, setHandoverBanner] = useState('');
  const [handoverError, setHandoverError] = useState('');

  const requestSeqRef = useRef(0);
  const lastFetchRef = useRef(0);
  const dashboardRef = useRef<DriverDashboard | null>(null);
  dashboardRef.current = dashboard;

  const lastRealtimeEventRef = useRef<string>('');

  const load = useCallback(
    async (isUserAction = false, isSilent = false) => {
      const now = Date.now();
      if (!isUserAction && isSilent && now - lastFetchRef.current < 2000) {
        return;
      }
      lastFetchRef.current = now;
      const seq = ++requestSeqRef.current;
      if (isUserAction) {
        setRefreshing(true);
      } else if (!dashboardRef.current && !isSilent) {
        setLoading(true);
      }
      setError('');
      setAvailabilityError('');
      setClaimError('');
      try {
        const [nextDashboard, nextProfile] = await Promise.all([
          getDriverDashboard(accessToken),
          getDriverProfile(accessToken).catch(() => null),
        ]);
        if (seq === requestSeqRef.current) {
          setDashboard(nextDashboard);
          if (nextProfile) setProfile(nextProfile);
        }
      } catch (cause) {
        if (seq === requestSeqRef.current) {
          // If dashboard data is already displayed, preserve it and only show inline banner if needed
          if (!dashboardRef.current) {
            setError(cause instanceof Error ? cause.message : 'Assignments unavailable.');
          }
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [accessToken],
  );

  useDriverRealtime(
    profile?.id,
    useCallback(
      (event: RealtimeEventPayload) => {
        // Deduplicate rapid successive events for the same entity
        const eventKey = `${event.eventType}-${event.orderId || event.entityId || ''}-${Math.floor(Date.now() / 1500)}`;
        if (lastRealtimeEventRef.current === eventKey) {
          return;
        }
        lastRealtimeEventRef.current = eventKey;

        // Bump sequence counter so older in-flight requests cannot overwrite live job state
        requestSeqRef.current += 1;

        if (event.eventType === 'JOB_CLAIMED' && event.orderId) {
          setDashboard(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              availablePickups: (prev.availablePickups || []).filter(j => j.orderId !== event.orderId),
              availableDeliveries: (prev.availableDeliveries || []).filter(j => j.orderId !== event.orderId),
            };
          });
        }
        // Background silent revalidation without replacing populated dashboard with spinner
        load(true, true);
      },
      [load],
    ),
    accessToken,
    !!accessToken,
  );

  useEffect(() => {
    load(false, false);
  }, [load]);

  useSafeFocusEffect(
    useCallback(() => {
      // Returning to screen revalidates quietly without showing full-page spinner
      load(false, true);
    }, [load]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          // Reconnect / foreground reconciliation without jarring UI replacement
          load(false, true);
        }
      },
    );
    return () => subscription.remove();
  }, [load]);

  // Bounded gentle fallback reconciliation (60s) for offline recovery
  useEffect(() => {
    const timer = setInterval(() => {
      load(false, true);
    }, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const handleClaimJob = async (orderId: string, jobType: 'pickup' | 'delivery') => {
    if (claimingId) return;
    requestSeqRef.current += 1;
    setClaimingId(orderId);
    setClaimError('');
    try {
      const res = await claimDriverJob(accessToken, orderId, jobType);
      if (res?.assignment?.id) {
        onJob(res.assignment.id);
        return;
      }
      await load(true, true);
    } catch (cause) {
      await load(true, true);
      setClaimError(
        cause instanceof Error
          ? cause.message
          : 'This job is no longer available or was claimed by another driver.',
      );
    } finally {
      setClaimingId(null);
    }
  };

  const openLookup = async (code: string) => {
    if (lookingUp) return;
    setLookingUp(true);
    setLookupError('');
    try {
      const result = await lookupDriverOrder(accessToken, code);
      onJob(result.assignmentId);
    } catch (cause) {
      setLookupError(cause instanceof Error ? cause.message : 'Assigned order not found.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleToggleAvailability = async () => {
    if (!profile || togglingAvailability) return;
    requestSeqRef.current += 1;
    const targetState = !profile.is_available;
    setTogglingAvailability(true);
    setAvailabilityError('');
    try {
      await setDriverAvailability(accessToken, targetState);
      setProfile(current => (current ? {...current, is_available: targetState} : null));
      const nextDashboard = await getDriverDashboard(accessToken);
      setDashboard(nextDashboard);
    } catch {
      setAvailabilityError('Unable to update availability. Please try again.');
    } finally {
      setTogglingAvailability(false);
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              load(true, true);
            }}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>DRIVER OPERATIONS</Text>
            <Text style={styles.title}>Today’s route</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                unreadNotificationCount && unreadNotificationCount > 0
                  ? `Driver notifications with ${unreadNotificationCount} unread`
                  : 'Driver notifications'
              }
              style={styles.icon}
              onPress={onNotifications}
            >
              <AppIcon name="bell" size={18} color="#111827" />
              {unreadNotificationCount && unreadNotificationCount > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Driver profile"
              style={styles.icon}
              onPress={onProfile}
            >
              <AppIcon name="user" size={18} color="#111827" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Global Loading Spinner */}
        {loading && !dashboard ? (
          <ActivityIndicator accessibilityLabel="Loading assignments" size="large" color="#151515" />
        ) : null}

        {/* Error Alert */}
        {error ? (
          <View style={styles.alert}>
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                load();
              }}
            >
              <Text style={styles.link}>Retry assignments</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {dashboard ? (
          <>
            <Text style={styles.date}>{dashboard.date}</Text>

            {/* ======================================================== */}
            {/* AVAILABILITY FOR JOBS CONTROL */}
            {/* ======================================================== */}
            <View style={styles.availabilityCard}>
              <View style={styles.availabilityInfo}>
                <Text style={styles.availabilityHeaderLabel}>Availability for Jobs</Text>
                {profile ? (
                  <>
                    <Text style={styles.availabilityStatusText}>
                      {profile.is_available ? 'Available' : 'Unavailable'}
                    </Text>
                    <Text style={styles.availabilitySubtitle}>
                      {profile.is_available
                        ? 'Ready to receive new jobs'
                        : "You won't receive new jobs"}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.availabilitySubtitle}>Loading availability state…</Text>
                )}
              </View>

              <TouchableOpacity
                accessibilityRole="switch"
                accessibilityLabel="Toggle job availability"
                accessibilityState={{checked: profile?.is_available ?? false}}
                disabled={!profile || togglingAvailability}
                style={[
                  styles.toggleButton,
                  profile?.is_available ? styles.toggleOnButton : styles.toggleOffButton,
                  (!profile || togglingAvailability) && styles.toggleDisabled,
                ]}
                onPress={handleToggleAvailability}
              >
                {togglingAvailability ? (
                  <ActivityIndicator
                    color={profile?.is_available ? '#FFFFFF' : '#151515'}
                    size="small"
                  />
                ) : (
                  <Text
                    style={[
                      styles.toggleText,
                      profile?.is_available ? styles.toggleOnText : styles.toggleOffText,
                    ]}
                  >
                    {profile?.is_available ? 'ON' : 'OFF'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Availability Error Banner */}
            {availabilityError ? (
              <View style={styles.availabilityErrorBanner} accessibilityRole="alert">
                <Text style={styles.availabilityErrorText}>{availabilityError}</Text>
              </View>
            ) : null}

            {/* Summary Metrics */}
            <View style={styles.summary}>
              <View>
                <Text style={styles.metric}>
                  {(dashboard.availablePickups?.length ?? 0) +
                    (dashboard.availableDeliveries?.length ?? 0)}
                </Text>
                <Text style={styles.summaryLabel}>Available</Text>
              </View>
              <View>
                <Text style={styles.metric}>
                  {dashboard.pickups.length + dashboard.deliveries.length}
                </Text>
                <Text style={styles.summaryLabel}>My Active</Text>
              </View>
              <View>
                <Text style={styles.metric}>{dashboard.summary.completed}</Text>
                <Text style={styles.summaryLabel}>Completed</Text>
              </View>
            </View>

            {/* Claim Error Alert */}
            {claimError ? (
              <View style={styles.claimErrorBanner} accessibilityRole="alert">
                <Text style={styles.claimErrorText}>{claimError}</Text>
              </View>
            ) : null}

            {/* ======================================================== */}
            {/* AVAILABLE JOBS QUEUES */}
            {/* ======================================================== */}
            <Text style={styles.sectionSuperHeading}>AVAILABLE JOBS</Text>

            <AvailableJobQueue
              title="Available Pickups"
              type="pickup"
              jobs={dashboard.availablePickups ?? []}
              claimingId={claimingId}
              onClaim={handleClaimJob}
            />

            <AvailableJobQueue
              title="Available Deliveries"
              type="delivery"
              jobs={dashboard.availableDeliveries ?? []}
              claimingId={claimingId}
              onClaim={handleClaimJob}
            />

            {/* ======================================================== */}
            {/* MY ACTIVE JOBS */}
            {/* ======================================================== */}
            <Text style={styles.sectionSuperHeading}>MY ACTIVE JOBS</Text>

            {/* Search / Scan Order */}
            <View style={styles.lookupCard}>
              <NativeQrScannerButton label="Scan Order QR" onScanned={openLookup} />
              <Text style={styles.lookupLabel}>Search Order</Text>
              <View style={styles.lookupRow}>
                <TextInput
                  accessibilityLabel="Order number or QR payload"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder="BW-20260921-95FFAB54"
                  value={lookupCode}
                  onChangeText={setLookupCode}
                  style={styles.input}
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={lookingUp}
                  style={styles.searchButton}
                  onPress={() => openLookup(lookupCode)}
                >
                  <Text style={styles.primaryText}>{lookingUp ? 'Finding…' : 'Find'}</Text>
                </TouchableOpacity>
              </View>
              {lookupError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {lookupError}
                </Text>
              ) : null}
            </View>

            {!dashboard.pickups.length && !dashboard.deliveries.length ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No active jobs assigned</Text>
                <Text style={styles.muted}>
                  Accept an available pickup or delivery above to begin.
                </Text>
              </View>
            ) : null}

            <JobQueue title="My Pickup Queue" jobs={dashboard.pickups} onJob={onJob} />

            {dashboard.pickups.length > 0 ? (() => {
              const pickedUpCount =
                dashboard.summary.pickedUpCount ??
                dashboard.pickups.filter(j =>
                  ['picked_up', 'in_transit_to_facility'].includes(j.orderStatus),
                ).length;
              const pendingPickupCount =
                dashboard.summary.pendingPickupCount ??
                dashboard.pickups.length - pickedUpCount;
              const canBulkHandover =
                dashboard.summary.readyForBulkHandover ??
                (pendingPickupCount === 0 && pickedUpCount > 0);
              return (
                <View style={styles.bulkHandoverCard}>
                  <Text style={styles.bulkHandoverTitle}>
                    Pickup Run Progress: {pickedUpCount} / {dashboard.pickups.length} Collected
                  </Text>
                  <Text style={styles.meta}>
                    {pendingPickupCount > 0
                      ? `${pendingPickupCount} pickup stop(s) remaining before facility handover.`
                      : 'All pickups collected! Drop off at the facility to complete this run.'}
                  </Text>
                  {handoverBanner ? (
                    <Text style={styles.handoverSuccessText}>{handoverBanner}</Text>
                  ) : null}
                  {handoverError ? (
                    <Text accessibilityRole="alert" style={styles.error}>{handoverError}</Text>
                  ) : null}
                  {canBulkHandover ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Complete Facility Handover (${pickedUpCount} Orders)`}
                      disabled={handingOver}
                      style={[styles.claimButton, handingOver && styles.claimButtonDisabled]}
                      onPress={async () => {
                        if (handingOver) return;
                        setHandingOver(true);
                        setHandoverError('');
                        setHandoverBanner('');
                        try {
                          const res = await bulkFacilityHandover(accessToken);
                          setHandoverBanner(
                            `Handed over ${res.handedOverCount} order(s) to facility.`,
                          );
                          await load(true);
                        } catch (cause) {
                          setHandoverError(
                            cause instanceof Error
                              ? cause.message
                              : 'Unable to complete facility handover.',
                          );
                        } finally {
                          setHandingOver(false);
                        }
                      }}
                    >
                      <Text style={styles.claimButtonText}>
                        {handingOver
                          ? 'Completing Handover…'
                          : `Complete Facility Handover (${pickedUpCount} ${pickedUpCount === 1 ? 'Order' : 'Orders'})`}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })() : null}

            <JobQueue title="My Delivery Queue" jobs={dashboard.deliveries} onJob={onJob} />
          </>
        ) : !loading && !error ? (
          <Text>No assignment data available.</Text>
        ) : null}

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.logout}
          onPress={() => {
            onLogout();
          }}
        >
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#F7F6F2',
  },
  content: {
    padding: 18,
    paddingBottom: 36,
    gap: 16,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: '800',
    color: '#67635B',
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#151515',
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2DED6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#DC2626',
    borderRadius: 99,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  date: {
    fontWeight: '700',
    color: '#67635B',
  },

  /* Availability Card */
  availabilityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2DED6',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  availabilityInfo: {
    flex: 1,
    gap: 3,
  },
  availabilityHeaderLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: '#6D685F',
    textTransform: 'uppercase',
  },
  availabilityStatusText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#151515',
    marginTop: 2,
  },
  availabilitySubtitle: {
    fontSize: 12,
    color: '#6D685F',
    fontWeight: '600',
    marginTop: 1,
  },
  toggleButton: {
    minWidth: 70,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOnButton: {
    backgroundColor: '#151515',
  },
  toggleOffButton: {
    backgroundColor: '#EDEAE3',
    borderWidth: 1,
    borderColor: '#D4D0C8',
  },
  toggleDisabled: {
    opacity: 0.6,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  toggleOnText: {
    color: '#FFFFFF',
  },
  toggleOffText: {
    color: '#6D685F',
  },
  availabilityErrorBanner: {
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#FFCDD2',
    borderRadius: 12,
    padding: 12,
  },
  availabilityErrorText: {
    color: '#C62828',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Claim Error Banner */
  claimErrorBanner: {
    backgroundColor: '#FFF3E0',
    borderWidth: 1,
    borderColor: '#FFE0B2',
    borderRadius: 12,
    padding: 12,
  },
  claimErrorText: {
    color: '#E65100',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Summary Metrics */
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#151515',
    borderRadius: 18,
    padding: 18,
  },
  metric: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900',
  },
  summaryLabel: {
    color: '#D8D5CE',
  },
  muted: {
    color: '#6D685F',
  },
  sectionSuperHeading: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.2,
    color: '#8A857B',
    marginTop: 8,
    textTransform: 'uppercase',
  },
  section: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 20,
    fontWeight: '900',
    color: '#181715',
  },
  countBadge: {
    backgroundColor: '#151515',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  lookupCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2DED6',
    padding: 14,
    gap: 10,
  },
  lookupLabel: {
    fontWeight: '900',
    fontSize: 16,
  },
  lookupRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CFCAC0',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchButton: {
    minWidth: 72,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#151515',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2DED6',
    padding: 16,
    gap: 9,
  },
  availableCard: {
    borderColor: '#C8E6C9',
    backgroundColor: '#FAFCFA',
    borderWidth: 1.5,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pickupBadge: {
    backgroundColor: '#E7F3EB',
  },
  deliveryBadge: {
    backgroundColor: '#E8EEF8',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  status: {
    fontWeight: '800',
    color: '#5E5A53',
  },
  availableTag: {
    fontWeight: '900',
    fontSize: 12,
    color: '#2E7D32',
  },
  orderId: {
    fontWeight: '900',
    fontSize: 15,
  },
  address: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '800',
  },
  meta: {
    color: '#6D685F',
  },
  customerContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F7F5F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  customerPhoneText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 2,
  },
  customerPhoneLink: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E7866',
    textDecorationLine: 'underline',
    marginTop: 2,
  },
  callCustomerButton: {
    backgroundColor: '#1E7866',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callCustomerButtonDisabled: {
    opacity: 0.45,
  },
  callCustomerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  primaryButton: {
    minHeight: 46,
    backgroundColor: '#151515',
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: {
    color: '#fff',
    fontWeight: '900',
  },
  claimButton: {
    minHeight: 48,
    backgroundColor: '#1B5E20',
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  claimButtonDisabled: {
    opacity: 0.6,
  },
  claimButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
  },
  empty: {
    backgroundColor: '#EDEAE3',
    borderRadius: 16,
    padding: 16,
  },
  emptyTitle: {
    fontWeight: '900',
    fontSize: 16,
  },
  alert: {
    backgroundColor: '#FFF0EE',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  error: {
    color: '#9A241E',
  },
  link: {
    fontWeight: '900',
  },
  logout: {
    alignItems: 'center',
    padding: 14,
  },
  logoutText: {
    color: '#8C2D26',
    fontWeight: '800',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  stopBadge: {
    backgroundColor: '#151515',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stopBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  pincodeBadge: {
    backgroundColor: '#EDEAE3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pincodeBadgeText: {
    color: '#3D3A34',
    fontSize: 11,
    fontWeight: '700',
  },
  bulkHandoverCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1DDD5',
    padding: 16,
    gap: 8,
  },
  bulkHandoverTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#151515',
  },
  handoverSuccessText: {
    color: '#1B5E20',
    fontWeight: '700',
    fontSize: 13,
  },
});
