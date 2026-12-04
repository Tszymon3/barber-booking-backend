package pl.uni.lodz.barberbooking.dto;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import pl.uni.lodz.barberbooking.entity.AppointmentStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

// Dane katalogu (usługi, fryzjerzy, wolne godziny) oraz rezerwacji wizyt.
public class BookingDtos {

    public record BarberDto(
            Long id,
            String firstName,
            String lastName,
            LocalDateTime nextAvailableSlot
    ) {}

    public record ServiceDto(
            Long id,
            String name,
            String description,
            String category,
            BigDecimal price,
            Integer durationMinutes
    ) {}

    public record AvailableSlotDto(
            LocalTime startTime,
            LocalTime endTime,
            List<Long> availableBarberIds
    ) {}

    // barberId = null oznacza „dowolny fryzjer”; existingClientId/guestName/guestPhone używa tylko fryzjer lub admin.
    public record CreateAppointmentRequest(
            @NotNull(message = "Musisz wybrać usługę") Long serviceId,
            Long barberId,
            @NotNull(message = "Data i godzina rozpoczęcia są wymagane")
            @Future(message = "Nie można zarezerwować wizyty w przeszłości")
            LocalDateTime startTime,
            Long existingClientId,
            @Size(max = 255, message = "Imię gościa może mieć maks. 255 znaków") String guestName,
            @Size(max = 255, message = "Telefon gościa może mieć maks. 255 znaków") String guestPhone,
            @Size(max = 500, message = "Notatka może mieć maks. 500 znaków") String notes
    ) {}

    public record UpdateAppointmentStatusRequest(
            @NotNull(message = "Status wizyty jest wymagany") AppointmentStatus status
    ) {}

    public record AppointmentResponse(
            Long id,
            LocalDateTime startTime,
            LocalDateTime endTime,
            Integer durationMinutes,
            AppointmentStatus status,
            Long serviceId,
            String serviceName,
            BigDecimal servicePrice,
            Long barberId,
            String barberName,
            String clientName,
            String clientPhone,
            String notes
    ) {}
}