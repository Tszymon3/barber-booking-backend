package pl.uni.lodz.barberbooking.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.uni.lodz.barberbooking.dto.BookingDtos.AvailableSlotDto;
import pl.uni.lodz.barberbooking.dto.BookingDtos.BarberDto;
import pl.uni.lodz.barberbooking.entity.*;
import pl.uni.lodz.barberbooking.exception.ApiException;
import pl.uni.lodz.barberbooking.repository.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

// Liczy wolne terminy: łączy godziny salonu, grafik fryzjera, jego nieobecności i już zajęte wizyty.
@Service
@RequiredArgsConstructor
public class AvailabilityService {

    private static final int SLOT_STEP_MINUTES = 15;
    private static final int DEFAULT_DURATION_MINUTES = 30;
    private static final int NEXT_SLOT_HORIZON_DAYS = 14;

    private final BarberServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final SalonWorkingHoursRepository workingHoursRepository;
    private final BarberScheduleRepository scheduleRepository;
    private final BarberAbsenceRepository absenceRepository;
    private final AppointmentRepository appointmentRepository;

    // Lista fryzjerów z najbliższym wolnym terminem — najszybciej dostępni na górze, bez terminów na końcu.
    @Transactional(readOnly = true)
    public List<BarberDto> getBarbersWithNextAvailableSlot(Long serviceId) {
        int duration = (serviceId != null) ? findService(serviceId).getDurationMinutes() : DEFAULT_DURATION_MINUTES;

        return userRepository.findAllByRole(Role.BARBER).stream()
                .map(barber -> new BarberDto(
                        barber.getId(),
                        barber.getFirstName(),
                        barber.getLastName(),
                        findNextAvailableSlot(barber.getId(), duration)
                ))
                .sorted(Comparator.comparing(
                        BarberDto::nextAvailableSlot,
                        Comparator.nullsLast(Comparator.naturalOrder())
                ))
                .toList();
    }

    // Wolne godziny (co 15 min) w danym dniu dla wybranej usługi; bez barberId sprawdza wszystkich fryzjerów.
    @Transactional(readOnly = true)
    public List<AvailableSlotDto> getAvailableSlots(LocalDate date, Long serviceId, Long barberId) {
        int duration = findService(serviceId).getDurationMinutes();

        SalonWorkingHours salonHours = findOpenSalonHours(date);
        if (salonHours == null) {
            return List.of();
        }

        List<User> candidateBarbers = (barberId != null)
                ? List.of(findBarber(barberId))
                : userRepository.findAllByRole(Role.BARBER);

        List<AvailableSlotDto> slots = new ArrayList<>();
        for (LocalTime start : candidateStartTimes(date, salonHours, duration)) {
            LocalTime end = start.plusMinutes(duration);
            List<Long> freeBarberIds = candidateBarbers.stream()
                    .filter(barber -> isBarberFree(barber.getId(), date, start, end, salonHours))
                    .map(User::getId)
                    .toList();

            if (!freeBarberIds.isEmpty()) {
                slots.add(new AvailableSlotDto(start, end, freeBarberIds));
            }
        }
        return slots;
    }

    // Sprawdza, czy fryzjer w tym czasie pracuje i nie ma urlopu/blokady ani innej wizyty.
    public boolean isBarberFree(
            Long barberId,
            LocalDate date,
            LocalTime startTime,
            LocalTime endTime,
            SalonWorkingHours salonHours
    ) {
        if (salonHours == null || !isOpen(salonHours) || !startTime.isBefore(endTime)) {
            return false;
        }

        BarberSchedule schedule = scheduleRepository.findByBarberIdAndDayOfWeek(barberId, date.getDayOfWeek())
                .orElse(null);

        if (schedule == null || schedule.isDayOff()
                || schedule.getStartTime() == null || schedule.getEndTime() == null) {
            return false;
        }

        // Fryzjer pracuje tylko wtedy, gdy jednocześnie salon jest otwarty i ma to w swoim grafiku.
        LocalTime effectiveStart = salonHours.getOpenTime().isAfter(schedule.getStartTime())
                ? salonHours.getOpenTime() : schedule.getStartTime();
        LocalTime effectiveEnd = salonHours.getCloseTime().isBefore(schedule.getEndTime())
                ? salonHours.getCloseTime() : schedule.getEndTime();

        if (startTime.isBefore(effectiveStart) || endTime.isAfter(effectiveEnd)) {
            return false;
        }

        LocalDateTime slotStart = LocalDateTime.of(date, startTime);
        LocalDateTime slotEnd = LocalDateTime.of(date, endTime);

        return absenceRepository.findConflictingAbsences(barberId, slotStart, slotEnd).isEmpty()
                && appointmentRepository.findConflictingAppointments(barberId, slotStart, slotEnd).isEmpty();
    }

    // Godziny salonu w danym dniu albo null, jeśli salon jest wtedy zamknięty.
    public SalonWorkingHours findOpenSalonHours(LocalDate date) {
        return workingHoursRepository.findByDayOfWeek(date.getDayOfWeek())
                .filter(this::isOpen)
                .orElse(null);
    }

    public BarberService findService(Long serviceId) {
        return serviceRepository.findById(serviceId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono wybranej usługi"));
    }

    // Szuka użytkownika i upewnia się, że to naprawdę fryzjer.
    public User findBarber(Long barberId) {
        User barber = userRepository.findById(barberId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono fryzjera"));
        if (barber.getRole() != Role.BARBER) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Wskazany użytkownik nie jest fryzjerem");
        }
        return barber;
    }

    // Pierwszy wolny termin fryzjera w ciągu najbliższych 14 dni (null, jeśli nic nie ma).
    private LocalDateTime findNextAvailableSlot(Long barberId, int duration) {
        LocalDate today = LocalDate.now();

        for (int dayOffset = 0; dayOffset < NEXT_SLOT_HORIZON_DAYS; dayOffset++) {
            LocalDate date = today.plusDays(dayOffset);
            SalonWorkingHours salonHours = findOpenSalonHours(date);
            if (salonHours == null) {
                continue;
            }

            for (LocalTime start : candidateStartTimes(date, salonHours, duration)) {
                if (isBarberFree(barberId, date, start, start.plusMinutes(duration), salonHours)) {
                    return LocalDateTime.of(date, start);
                }
            }
        }
        return null;
    }

    // Kolejne godziny startu co 15 min, przy których usługa zmieści się przed zamknięciem (pomija godziny, które już minęły).
    private List<LocalTime> candidateStartTimes(LocalDate date, SalonWorkingHours salonHours, int duration) {
        List<LocalTime> result = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime closing = LocalDateTime.of(date, salonHours.getCloseTime());
        LocalDateTime current = LocalDateTime.of(date, salonHours.getOpenTime());

        while (!current.plusMinutes(duration).isAfter(closing)) {
            if (!current.isBefore(now)) {
                result.add(current.toLocalTime());
            }
            current = current.plusMinutes(SLOT_STEP_MINUTES);
        }
        return result;
    }

    private boolean isOpen(SalonWorkingHours hours) {
        return !hours.isClosed()
                && hours.getOpenTime() != null
                && hours.getCloseTime() != null
                && hours.getOpenTime().isBefore(hours.getCloseTime());
    }
}