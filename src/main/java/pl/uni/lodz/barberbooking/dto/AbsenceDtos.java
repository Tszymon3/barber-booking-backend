package pl.uni.lodz.barberbooking.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

// Dane nieobecności / blokady czasu fryzjera.
public class AbsenceDtos {

    // barberId podaje tylko admin; fryzjer może go pominąć (blokada zawsze trafia do niego).
    public record CreateAbsenceRequest(
            Long barberId,
            @NotNull(message = "Data i godzina rozpoczęcia są wymagane")
            LocalDateTime startTime,
            @NotNull(message = "Data i godzina zakończenia są wymagane")
            LocalDateTime endTime,
            @Size(max = 255, message = "Powód może mieć maks. 255 znaków")
            String reason
    ) {}

    public record AbsenceResponse(
            Long id,
            Long barberId,
            String barberName,
            LocalDateTime startTime,
            LocalDateTime endTime,
            String reason
    ) {}
}
