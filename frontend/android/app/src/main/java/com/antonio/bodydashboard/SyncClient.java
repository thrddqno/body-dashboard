package com.antonio.bodydashboard;

import android.annotation.SuppressLint;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.function.BooleanSupplier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Sends to the home server only when it holds the exact certificate from the pairing code. */
final class SyncClient {

    record Reply(int status, String body) {}

    /** No connection was made, or not to the paired server, so the changes cannot have arrived. */
    static final class NotSentException extends IOException {
        NotSentException(IOException cause) {
            super(cause);
        }
    }

    private SyncClient() {}

    // The certificate is checked byte for byte, which is stricter than the name check it replaces. The server has no
    // public name, and its address can change.
    /**
     * @param maySend asked once connected, right before anything is sent
     * @return null when maySend refused
     */
    @SuppressLint("BadHostnameVerifier")
    static Reply post(String url, String token, String certificate, String body, BooleanSupplier maySend)
        throws IOException, GeneralSecurityException {
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[] { new PairedCertificate(certificate) }, null);
        // The cast refuses anything but HTTPS before the token is used.
        HttpsURLConnection connection = (HttpsURLConnection) new URL(url + "/api/sync").openConnection(Proxy.NO_PROXY);
        try {
            connection.setSSLSocketFactory(tls.getSocketFactory());
            connection.setHostnameVerifier((host, session) -> true);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setDoOutput(true);
            try {
                connection.connect();
            } catch (IOException e) {
                throw new NotSentException(e);
            }
            if (!maySend.getAsBoolean()) return null;
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            return new Reply(status, read(status < 400 ? connection.getInputStream() : connection.getErrorStream()));
        } finally {
            connection.disconnect();
        }
    }

    private static String read(InputStream stream) throws IOException {
        if (stream == null) return "";
        try (InputStream in = stream) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            for (int count; (count = in.read(buffer)) != -1; ) out.write(buffer, 0, count);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    @SuppressLint("CustomX509TrustManager")
    private record PairedCertificate(String expected) implements X509TrustManager {
        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            try {
                byte[] actual = MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                if (MessageDigest.isEqual(actual, fromHex(expected))) return;
            } catch (GeneralSecurityException | RuntimeException e) {
                throw new CertificateException(e);
            }
            throw new CertificateException("Not the paired server");
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            throw new CertificateException("Not a server");
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return new X509Certificate[0];
        }

        private static byte[] fromHex(String hex) {
            byte[] bytes = new byte[hex.length() / 2];
            for (int i = 0; i < bytes.length; i++) bytes[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
            return bytes;
        }
    }
}
