import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Image, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {deleteCustomerAccount, getCustomerProfile, updateCustomerName, validateName} from '../services/profileApi';
import type {CustomerRecord} from '../services/profileApi';
import {useSafeFocusEffect} from '../hooks/useSafeFocusEffect';

type Props = {
  accessToken: string;
  fallbackEmail?: string | null;
  fallbackName?: string | null;
  onBack: () => void;
  onAddresses: () => void;
  onLogout: () => Promise<void>;
  onProfileUpdated?: (
    updated: string | {fullName?: string; phone?: string | null},
  ) => void;
};

export default function ProfileScreen({accessToken, fallbackEmail, fallbackName, onBack, onAddresses, onLogout, onProfileUpdated}: Props) {
  const [record, setRecord] = useState<CustomerRecord | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const requestSeqRef = useRef(0);
  const recordRef = useRef<CustomerRecord | null>(null);
  recordRef.current = record;
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;

  const load = useCallback(async (isRefresh = false) => {
    const seq = ++requestSeqRef.current;
    if (isRefresh) setRefreshing(true);
    else if (!recordRef.current) setLoading(true);
    setError('');
    try {
      const result = await getCustomerProfile(accessToken);
      if (seq === requestSeqRef.current) {
        setRecord(result);
        setName(result.profiles?.full_name ?? fallbackName ?? '');
        if (result.profiles?.phone) {
          onProfileUpdatedRef.current?.({
            fullName: result.profiles?.full_name ?? undefined,
            phone: result.profiles.phone,
          });
        }
      }
    } catch (cause) {
      if (seq === requestSeqRef.current) {
        setError(cause instanceof Error ? cause.message : 'Profile unavailable.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [accessToken, fallbackName]);

  useEffect(() => {load();}, [load]);

  useSafeFocusEffect(
    useCallback(() => {
      load(true);
    }, [load]),
  );

  const save = async () => {
    const issue = validateName(name);
    if (issue) {setError(issue); return;}
    setSaving(true); setError(''); setSuccess('');
    try {
      const updated = await updateCustomerName(accessToken, name);
      setRecord(current => current ? {...current, profiles: {...current.profiles, ...updated}} : current);
      onProfileUpdated?.({
        fullName: name,
        phone: (updated as any)?.phone ?? recordRef.current?.profiles?.phone ?? null,
      });
      setSuccess('Profile saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete Account?',
      'This will permanently delete your account, push notification tokens, and saved addresses. You will be signed out immediately.\n\nNote: Active orders cannot be in progress. This action cannot be undone.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            setError('');
            try {
              await deleteCustomerAccount(accessToken);
              Alert.alert('Account Deleted', 'Your account and personal data have been removed.', [
                {text: 'OK', onPress: () => { onLogout(); }},
              ]);
            } catch (cause) {
              const msg = cause instanceof Error ? cause.message : 'Unable to delete account.';
              Alert.alert('Cannot Delete Account', msg);
              setError(msg);
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
        }>
        <TouchableOpacity onPress={onBack}><Text style={styles.link}>← Back</Text></TouchableOpacity>
        <Text style={styles.title}>Your profile</Text>
        {loading && !record ? <ActivityIndicator accessibilityLabel="Loading profile" /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {success ? <Text accessibilityRole="alert">{success}</Text> : null}
        {!record && !loading ? <TouchableOpacity onPress={() => {load();}}><Text style={styles.link}>Retry</Text></TouchableOpacity> : null}
        {record ? (
          <>
            {record.profiles?.avatar_path && /^https?:\/\//i.test(record.profiles.avatar_path) ? (
              <Image
                source={{uri: record.profiles.avatar_path}}
                accessibilityLabel="Profile photo"
                style={styles.avatar}
              />
            ) : null}
            <Text style={styles.label}>Name</Text>
            <TextInput accessibilityLabel="Full name" style={styles.input} value={name} onChangeText={setName} maxLength={150} autoCapitalize="words" />
            <TouchableOpacity style={styles.button} disabled={saving} onPress={() => {save();}}>
              <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save name'}</Text>
            </TouchableOpacity>
            <View style={styles.card}>
              <Text style={styles.label}>Email</Text>
              <Text>{record.profiles?.email || fallbackEmail || 'No email saved'}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>Verified phone</Text>
              <Text>{record.profiles?.phone || 'Not added'}</Text>
              <Text>Phone changes require a new verified login.</Text>
            </View>
            <TouchableOpacity onPress={onAddresses} style={styles.card}>
              <Text style={styles.link}>Manage saved addresses →</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Alert.alert('Log out?', 'You will need to verify your phone to sign in again.', [{text: 'Stay'}, {text: 'Log out', onPress: () => {onLogout();}}])}>
              <Text style={styles.link}>Log out</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Delete Account"
              style={styles.deleteButton}
              disabled={deleting}
              onPress={confirmDeleteAccount}>
              <Text style={styles.deleteButtonText}>{deleting ? 'Deleting Account…' : 'Delete Account'}</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: '#fff'},
  content: {padding: 20, gap: 14},
  title: {fontSize: 24, fontWeight: '700'},
  avatar: {width: 64, height: 64, borderRadius: 32, backgroundColor: '#F3F4F6'},
  label: {fontWeight: '700'},
  input: {borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 12},
  button: {backgroundColor: '#111', borderRadius: 10, padding: 14},
  buttonText: {color: '#fff', textAlign: 'center', fontWeight: '700'},
  card: {borderWidth: 1, borderColor: '#ddd', borderRadius: 12, padding: 14, gap: 7},
  link: {fontWeight: '700'},
  error: {color: '#a11'},
  deleteButton: {
    marginTop: 20,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e57373',
    backgroundColor: '#ffebee',
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#c62828',
    fontWeight: '700',
    fontSize: 14,
  },
});
