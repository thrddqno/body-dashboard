package com.antonio.bodydashboard.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;

/** Lets only the paired phone reach sync. With no token configured, sync is off. */
final class SyncTokenFilter extends OncePerRequestFilter {
    private static final int MIN_TOKEN_LENGTH = 32;

    private final byte[] expected;

    SyncTokenFilter(String token) {
        if (!token.isBlank() && token.length() < MIN_TOKEN_LENGTH) {
            throw new IllegalStateException("SYNC_TOKEN must be at least " + MIN_TOKEN_LENGTH + " characters");
        }
        this.expected = token.isBlank() ? null : ("Bearer " + token).getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (expected == null) {
            response.setStatus(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !MessageDigest.isEqual(expected, header.getBytes(StandardCharsets.UTF_8))) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }
        chain.doFilter(request, response);
    }
}
