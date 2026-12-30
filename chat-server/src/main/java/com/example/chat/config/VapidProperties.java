package com.example.chat.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "vapid")
public record VapidProperties(
    String publicKey,
    String privateKey,
    String subject
) {}
