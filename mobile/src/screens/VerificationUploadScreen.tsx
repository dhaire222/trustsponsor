import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';

interface Props {
  apiBaseUrl: string;
  bearerToken: string;
}

const DOC_TYPES = [
  'id_front',
  'id_back',
  'selfie',
  'commercial_register',
  'tax_cert',
  'club_license',
] as const;

export function VerificationUploadScreen({ apiBaseUrl, bearerToken }: Props) {
  const [requestId, setRequestId] = useState('');
  const [docType, setDocType] = useState<(typeof DOC_TYPES)[number]>('id_front');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [base64Content, setBase64Content] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>('لم يتم رفع أي وثيقة بعد.');
  const [isError, setIsError] = useState(false);

  const handleUpload = async () => {
    setIsError(false);

    if (!apiBaseUrl.trim() || !bearerToken.trim()) {
      setIsError(true);
      setResult('يرجى إدخال API Base URL و Bearer Token أولاً.');
      return;
    }

    if (!requestId.trim() || !base64Content.trim()) {
      setIsError(true);
      setResult('يرجى إدخال Request ID ومحتوى Base64 للوثيقة.');
      return;
    }

    setLoading(true);
    try {
      const cleanUrl = apiBaseUrl.trim().replace(/\/$/, '');
      const res = await fetch(`${cleanUrl}/api/verifications/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken.trim()}`,
        },
        body: JSON.stringify({
          requestId: requestId.trim(),
          docType,
          mimeType: mimeType.trim(),
          base64Content: base64Content.trim(),
        }),
      });

      const data = await res.json();
      setIsError(!res.ok);
      setResult(JSON.stringify(data, null, 2));
    } catch (err) {
      setIsError(true);
      setResult(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>رفع وثيقة تحقق</Text>
      <Text style={styles.subtitle}>
        يرسل الطلب إلى `/api/verifications/documents` مع فحص النوع والحجم وحساب SHA-256.
      </Text>

      <Text style={styles.label}>Request ID</Text>
      <TextInput
        style={styles.input}
        value={requestId}
        onChangeText={setRequestId}
        placeholder="uuid-request-id"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
      />

      <Text style={styles.label}>نوع الوثيقة (Doc Type)</Text>
      <View style={styles.chips}>
        {DOC_TYPES.map((item) => {
          const active = item === docType;
          return (
            <TouchableOpacity
              key={item}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setDocType(item)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>MIME Type</Text>
      <TextInput
        style={styles.input}
        value={mimeType}
        onChangeText={setMimeType}
        placeholder="image/jpeg | image/png | application/pdf"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Base64 Content</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={base64Content}
        onChangeText={setBase64Content}
        placeholder="الصق محتوى الملف بصيغة Base64..."
        placeholderTextColor="#64748b"
        multiline
        autoCapitalize="none"
      />

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleUpload}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#04130d" />
        ) : (
          <Text style={styles.buttonText}>إرسال الوثيقة بأمان</Text>
        )}
      </TouchableOpacity>

      <View style={[styles.resultBox, isError && styles.resultError]}>
        <Text style={styles.resultText}>{result}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  title: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 12,
    lineHeight: 18,
  },
  label: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  input: {
    backgroundColor: '#162238',
    borderWidth: 1,
    borderColor: '#263a59',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 13,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#162238',
    borderWidth: 1,
    borderColor: '#263a59',
  },
  chipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: '#10b981',
  },
  chipText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#34d399',
  },
  button: {
    marginTop: 8,
    backgroundColor: '#10b981',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#04130d',
    fontWeight: '700',
    fontSize: 14,
  },
  resultBox: {
    marginTop: 6,
    backgroundColor: '#050911',
    borderWidth: 1,
    borderColor: '#1e2f47',
    borderRadius: 10,
    padding: 12,
  },
  resultError: {
    borderColor: '#ef4444',
  },
  resultText: {
    color: '#a7f3d0',
    fontSize: 12,
    fontFamily: 'monospace',
  },
});
