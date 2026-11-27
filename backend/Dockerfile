# Multi-stage build for MediApproveAI Spring Boot backend (Java 17)
FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /app

COPY pom.xml .
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -q -DskipTests package

FROM eclipse-temurin:17-jre-jammy
WORKDIR /app

COPY --from=build /app/target/*.jar app.jar

EXPOSE 8080

# Derive JDBC DB_URL from Render/Railway DB_HOST or standard env vars, and size heap for 512MB free-tier RAM
ENTRYPOINT ["sh", "-c", "if [ -z \"$DB_URL\" ] && [ -n \"$DB_HOST\" ]; then export DB_URL=\"jdbc:postgresql://${DB_HOST}:${DB_PORT:-5432}/${DB_NAME:-mediapprove}?sslmode=prefer\"; fi; exec java -XX:MaxRAMPercentage=75.0 -XX:+UseSerialGC -Dserver.port=${PORT:-${SERVER_PORT:-8080}} -jar /app/app.jar"]
