package com.mediapprove;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

import com.mediapprove.config.AiProperties;

@SpringBootApplication
@EnableConfigurationProperties(AiProperties.class)
public class MediApproveApplication {
    public static void main(String[] args) {
        SpringApplication.run(MediApproveApplication.class, args);
    }
}
