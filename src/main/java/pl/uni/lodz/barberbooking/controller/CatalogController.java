package pl.uni.lodz.barberbooking.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import pl.uni.lodz.barberbooking.dto.BookingDtos.*;
import pl.uni.lodz.barberbooking.repository.BarberServiceRepository;
import pl.uni.lodz.barberbooking.service.AvailabilityService;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

// Publiczny katalog (bez tokena): usługi, fryzjerzy z najbliższym terminem i wolne godziny.
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CatalogController {

    private final BarberServiceRepository serviceRepository;
    private final AvailabilityService availabilityService;

    // Lista usług z opcjonalnym filtrem kategorii (chipy) i wyszukiwarką po nazwie/opisie (bez wielkości liter).
    @GetMapping("/services")
    public ResponseEntity<List<ServiceDto>> getAllServices(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search
    ) {
        String categoryFilter = (category != null && !category.isBlank()) ? category.trim() : null;
        String searchFilter = (search != null && !search.isBlank()) ? search.trim().toLowerCase(Locale.ROOT) : null;

        List<ServiceDto> services = serviceRepository.findAll().stream()
                .filter(s -> categoryFilter == null || categoryFilter.equalsIgnoreCase(s.getCategory()))
                .filter(s -> searchFilter == null
                        || containsIgnoreCase(s.getName(), searchFilter)
                        || containsIgnoreCase(s.getDescription(), searchFilter))
                .map(s -> new ServiceDto(
                        s.getId(),
                        s.getName(),
                        s.getDescription(),
                        s.getCategory(),
                        s.getPrice(),
                        s.getDurationMinutes()
                ))
                .toList();
        return ResponseEntity.ok(services);
    }

    @GetMapping("/barbers")
    public ResponseEntity<List<BarberDto>> getAllBarbers(@RequestParam(required = false) Long serviceId) {
        return ResponseEntity.ok(availabilityService.getBarbersWithNextAvailableSlot(serviceId));
    }

    @GetMapping("/slots")
    public ResponseEntity<List<AvailableSlotDto>> getAvailableSlots(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam Long serviceId,
            @RequestParam(required = false) Long barberId
    ) {
        return ResponseEntity.ok(availabilityService.getAvailableSlots(date, serviceId, barberId));
    }

    private static boolean containsIgnoreCase(String text, String lowerCasePhrase) {
        return text != null && text.toLowerCase(Locale.ROOT).contains(lowerCasePhrase);
    }
}