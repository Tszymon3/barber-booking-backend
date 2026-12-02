package pl.uni.lodz.barberbooking.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.uni.lodz.barberbooking.dto.AbsenceDtos.AbsenceResponse;
import pl.uni.lodz.barberbooking.dto.AbsenceDtos.CreateAbsenceRequest;
import pl.uni.lodz.barberbooking.service.AbsenceService;

import java.util.List;

// Endpointy nieobecności/blokad czasu — tylko dla fryzjera (swoje) i admina (wszystkie).
@RestController
@RequestMapping("/api/absences")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('BARBER', 'ADMIN')")
public class AbsenceController {

    private final AbsenceService absenceService;

    @PostMapping
    public ResponseEntity<AbsenceResponse> createAbsence(@Valid @RequestBody CreateAbsenceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(absenceService.createAbsence(request));
    }

    @GetMapping
    public ResponseEntity<List<AbsenceResponse>> getAbsences(@RequestParam(required = false) Long barberId) {
        return ResponseEntity.ok(absenceService.getAbsences(barberId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteAbsence(@PathVariable Long id) {
        absenceService.deleteAbsence(id);
        return ResponseEntity.noContent().build();
    }
}
