package com.mediapprove.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
public class PdfTextExtractorService {

    public String extractText(String fileName, String contentType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return "";
        }
        String lowerName = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        String lowerType = contentType != null ? contentType.toLowerCase(Locale.ROOT) : "";

        if (lowerName.endsWith(".pdf") || lowerType.contains("pdf")) {
            try (PDDocument document = Loader.loadPDF(bytes)) {
                PDFTextStripper stripper = new PDFTextStripper();
                return stripper.getText(document).trim();
            } catch (IOException ex) {
                return new String(bytes, StandardCharsets.UTF_8).trim();
            }
        }

        if (isImage(lowerName, lowerType)) {
            return "";
        }

        return new String(bytes, StandardCharsets.UTF_8).trim();
    }

    public boolean isImage(String fileName, String contentType) {
        String lowerName = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        String lowerType = contentType != null ? contentType.toLowerCase(Locale.ROOT) : "";
        return lowerType.startsWith("image/")
                || lowerName.endsWith(".png")
                || lowerName.endsWith(".jpg")
                || lowerName.endsWith(".jpeg")
                || lowerName.endsWith(".webp");
    }
}
