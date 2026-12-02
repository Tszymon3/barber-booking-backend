package pl.uni.lodz.barberbooking.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.uni.lodz.barberbooking.dto.AbsenceDtos.AbsenceResponse;
import pl.uni.lodz.barberbooking.dto.AbsenceDtos.CreateAbsenceRequest;
import pl.uni.lodz.barberbooking.entity.BarberAbsence;
import pl.uni.lodz.barberbooking.entity.Role;
import pl.uni.lodz.barberbooking.entity.User;
import pl.uni.lodz.barberbooking.exception.ApiException;
import pl.uni.lodz.barberbooking.repository.BarberAbsenceRepository;
import pl.uni.lodz.barberbooking.security.SecurityUtils;

import java.util.List;

// Nieobecności i blokady czasu fryzjerów (urlop, przerwa itp.). Fryzjer zarządza tylko swoimi, admin wszystkimi.
@Service
@RequiredArgsConstructor
public class AbsenceService {

    private final BarberAbsenceRepository absenceRepository;
    private final AvailabilityService availabilityService;

    // Dodaje blokadę: fryzjer zawsze sobie, admin dowolnemu fryzjerowi (musi podać barberId).
    @Transactional
    public AbsenceResponse createAbsence(CreateAbsenceRequest request) {
        User currentUser = SecurityUtils.currentUser();

        if (!request.startTime().isBefore(request.endTime())) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Data i godzina rozpoczęcia muszą być wcześniejsze niż data i godzina zakończenia");
        }

        User barber;
        if (isAdmin(currentUser)) {
            if (request.barberId() == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Administrator musi podać ID fryzjera");
            }
            barber = availabilityService.findBarber(request.barberId());
        } else {
            if (request.barberId() != null && !request.barberId().equals(currentUser.getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Fryzjer może dodać nieobecność wyłącznie dla siebie");
            }
            barber = currentUser;
        }

        BarberAbsence absence = BarberAbsence.builder()
                .barber(barber)
                .startDateTime(request.startTime())
                .endDateTime(request.endTime())
                .reason(request.reason() == null || request.reason().isBlank() ? null : request.reason().trim())
                .build();

        return mapToResponse(absenceRepository.save(absence));
    }

    // Lista blokad: fryzjer dostaje swoje, admin wszystkie albo jednego fryzjera (barberId).
    @Transactional(readOnly = true)
    public List<AbsenceResponse> getAbsences(Long barberId) {
        User currentUser = SecurityUtils.currentUser();

        List<BarberAbsence> absences;
        if (isAdmin(currentUser)) {
            absences = (barberId != null)
                    ? absenceRepository.findAllByBarberIdOrderByStartDateTimeAsc(barberId)
                    : absenceRepository.findAllByOrderByStartDateTimeAsc();
        } else {
            if (barberId != null && !barberId.equals(currentUser.getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Fryzjer może przeglądać wyłącznie swoje nieobecności");
            }
            absences = absenceRepository.findAllByBarberIdOrderByStartDateTimeAsc(currentUser.getId());
        }

        return absences.stream()
                .map(this::mapToResponse)
                .toList();
    }

    // Usuwa blokadę: fryzjer tylko swoją, admin każdą.
    @Transactional
    public void deleteAbsence(Long absenceId) {
        User currentUser = SecurityUtils.currentUser();

        BarberAbsence absence = absenceRepository.findById(absenceId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono nieobecności"));

        if (!isAdmin(currentUser) && !absence.getBarber().getId().equals(currentUser.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Nie masz uprawnień do usunięcia tej nieobecności");
        }

        absenceRepository.delete(absence);
    }

    private static boolean isAdmin(User user) {
        return user.getRole() == Role.ADMIN;
    }

    private AbsenceResponse mapToResponse(BarberAbsence absence) {
        User barber = absence.getBarber();
        return new AbsenceResponse(
                absence.getId(),
                barber.getId(),
                barber.getFirstName() + " " + barber.getLastName(),
                absence.getStartDateTime(),
                absence.getEndDateTime(),
                absence.getReason()
        );
    }
}
