package pl.uni.lodz.barberbooking.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import pl.uni.lodz.barberbooking.dto.BookingDtos.*;
import pl.uni.lodz.barberbooking.entity.*;
import pl.uni.lodz.barberbooking.exception.ApiException;
import pl.uni.lodz.barberbooking.repository.AppointmentRepository;
import pl.uni.lodz.barberbooking.repository.UserRepository;
import pl.uni.lodz.barberbooking.security.SecurityUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// Rezerwacje: tworzenie, listy wizyt, kalendarze fryzjerów/salonu i anulowanie.
@Service
public class AppointmentService {

    private static final int CLIENT_CANCEL_LIMIT_HOURS = 2;

    private final AppointmentRepository appointmentRepository;
    private final UserRepository userRepository;
    private final AvailabilityService availabilityService;
    private final TransactionTemplate transactionTemplate;

    public AppointmentService(
            AppointmentRepository appointmentRepository,
            UserRepository userRepository,
            AvailabilityService availabilityService,
            PlatformTransactionManager transactionManager
    ) {
        this.appointmentRepository = appointmentRepository;
        this.userRepository = userRepository;
        this.availabilityService = availabilityService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    // Zapisuje nową wizytę. Blokada obejmuje cały zapis razem z commitem, żeby dwie osoby nie zajęły tego samego terminu.
    public synchronized AppointmentResponse createAppointment(CreateAppointmentRequest request) {
        return transactionTemplate.execute(status -> doCreateAppointment(request));
    }

    private AppointmentResponse doCreateAppointment(CreateAppointmentRequest request) {
        User currentUser = SecurityUtils.currentUser();
        BarberService service = availabilityService.findService(request.serviceId());

        LocalDateTime startTime = request.startTime();
        LocalDateTime endTime = startTime.plusMinutes(service.getDurationMinutes());
        LocalDate date = startTime.toLocalDate();

        SalonWorkingHours salonHours = availabilityService.findOpenSalonHours(date);
        if (salonHours == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Salon jest zamknięty w tym dniu");
        }
        if (startTime.toLocalTime().isBefore(salonHours.getOpenTime())
                || !endTime.toLocalDate().equals(date)
                || endTime.toLocalTime().isAfter(salonHours.getCloseTime())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Wizyta musi mieścić się w godzinach otwarcia salonu");
        }

        User barber = (request.barberId() != null)
                ? checkChosenBarber(request.barberId(), date, startTime, endTime, salonHours)
                : findFirstFreeBarber(date, startTime, endTime, salonHours);

        Appointment.AppointmentBuilder appointment = Appointment.builder()
                .barber(barber)
                .service(service)
                .startTime(startTime)
                .endTime(endTime)
                .price(service.getPrice())
                .status(AppointmentStatus.CONFIRMED)
                .notes(trimToNull(request.notes()));

        // Klient rezerwuje zawsze dla siebie; fryzjer/admin podaje konto klienta albo dane gościa bez konta.
        if (currentUser.getRole() == Role.CLIENT) {
            appointment.client(currentUser);
        } else if (request.existingClientId() != null) {
            appointment.client(findClient(request.existingClientId()));
        } else if (trimToNull(request.guestName()) != null && trimToNull(request.guestPhone()) != null) {
            appointment.guestName(trimToNull(request.guestName()))
                    .guestPhone(trimToNull(request.guestPhone()));
        } else {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Podaj ID zarejestrowanego klienta lub imię i numer telefonu gościa");
        }

        return mapToResponse(appointmentRepository.save(appointment.build()));
    }

    // Wizyty zalogowanego klienta, od najnowszej.
    @Transactional(readOnly = true)
    public List<AppointmentResponse> getMyAppointments() {
        User currentUser = SecurityUtils.currentUser();
        return appointmentRepository.findAllByClientIdOrderByStartTimeDesc(currentUser.getId())
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // Grafik jednego fryzjera na dzień: fryzjer widzi tylko siebie, admin musi wskazać barberId.
    @Transactional(readOnly = true)
    public List<AppointmentResponse> getBarberDayCalendar(Long barberId, LocalDate date) {
        User currentUser = SecurityUtils.currentUser();
        Long targetBarberId;

        if (currentUser.getRole() == Role.ADMIN) {
            if (barberId == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Administrator musi podać ID fryzjera");
            }
            targetBarberId = barberId;
        } else {
            if (barberId != null && !barberId.equals(currentUser.getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Fryzjer może przeglądać wyłącznie swój własny grafik");
            }
            targetBarberId = currentUser.getId();
        }

        return appointmentRepository
                .findBarberAppointmentsInRange(targetBarberId, date.atStartOfDay(), date.plusDays(1).atStartOfDay())
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // Wszystkie wizyty w salonie (wszyscy fryzjerzy) w danym dniu — tylko dla admina.
    @Transactional(readOnly = true)
    public List<AppointmentResponse> getSalonDayCalendar(LocalDate date) {
        return appointmentRepository
                .findAllAppointmentsInRange(date.atStartOfDay(), date.plusDays(1).atStartOfDay())
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // Zmienia status wizyty z poziomu grafiku: fryzjer tylko u siebie, admin każdej; anulowanej i zakończonej nie ruszamy.
    @Transactional
    public AppointmentResponse updateAppointmentStatus(Long appointmentId, AppointmentStatus newStatus) {
        User currentUser = SecurityUtils.currentUser();

        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono wizyty"));

        if (currentUser.getRole() == Role.BARBER && !appointment.getBarber().getId().equals(currentUser.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Fryzjer może zmieniać status wyłącznie wizyt u siebie");
        }

        if (appointment.getStatus() == AppointmentStatus.CANCELLED
                || appointment.getStatus() == AppointmentStatus.COMPLETED) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Nie można zmienić statusu anulowanej ani zakończonej wizyty");
        }

        if (appointment.getStatus() == newStatus) {
            return mapToResponse(appointment);
        }

        appointment.setStatus(newStatus);
        return mapToResponse(appointment);
    }

    // Anuluje wizytę: klient tylko swoją (CONFIRMED i najpóźniej 2h przed), fryzjer tylko u siebie, admin każdą.
    @Transactional
    public AppointmentResponse cancelAppointment(Long appointmentId) {
        User currentUser = SecurityUtils.currentUser();

        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono wizyty"));

        if (appointment.getStatus() == AppointmentStatus.CANCELLED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Ta wizyta została już anulowana");
        }
        if (appointment.getStatus() == AppointmentStatus.COMPLETED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Nie można anulować zakończonej wizyty");
        }

        switch (currentUser.getRole()) {
            case CLIENT -> {
                if (appointment.getClient() == null || !appointment.getClient().getId().equals(currentUser.getId())) {
                    throw new ApiException(HttpStatus.FORBIDDEN, "Nie masz uprawnień do anulowania tej wizyty");
                }
                if (appointment.getStatus() == AppointmentStatus.ARRIVED
                        || appointment.getStatus() == AppointmentStatus.IN_PROGRESS) {
                    throw new ApiException(HttpStatus.BAD_REQUEST,
                            "Nie można anulować wizyty, gdy klient jest już na miejscu lub usługa jest w trakcie");
                }
                if (!LocalDateTime.now().plusHours(CLIENT_CANCEL_LIMIT_HOURS).isBefore(appointment.getStartTime())) {
                    throw new ApiException(HttpStatus.BAD_REQUEST,
                            "Wizytę można anulować najpóźniej 2 godziny przed jej rozpoczęciem");
                }
            }
            case BARBER -> {
                if (!appointment.getBarber().getId().equals(currentUser.getId())) {
                    throw new ApiException(HttpStatus.FORBIDDEN, "Fryzjer może anulować wyłącznie wizyty u siebie");
                }
            }
            case ADMIN -> {
                // Admin może anulować każdą wizytę.
            }
        }

        appointment.setStatus(AppointmentStatus.CANCELLED);
        return mapToResponse(appointment);
    }

    // Sprawdza wybranego przez klienta fryzjera i czy ma wolny ten termin.
    private User checkChosenBarber(Long barberId, LocalDate date, LocalDateTime start, LocalDateTime end,
                                   SalonWorkingHours salonHours) {
        User barber = availabilityService.findBarber(barberId);
        if (!availabilityService.isBarberFree(barber.getId(), date, start.toLocalTime(), end.toLocalTime(), salonHours)) {
            throw new ApiException(HttpStatus.CONFLICT, "Wybrany termin u tego fryzjera jest już zajęty");
        }
        return barber;
    }

    // Opcja „dowolny fryzjer” — bierze pierwszego, który ma wolny ten termin.
    private User findFirstFreeBarber(LocalDate date, LocalDateTime start, LocalDateTime end,
                                     SalonWorkingHours salonHours) {
        return userRepository.findAllByRole(Role.BARBER).stream()
                .filter(b -> availabilityService.isBarberFree(
                        b.getId(), date, start.toLocalTime(), end.toLocalTime(), salonHours))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "Brak wolnych fryzjerów w wybranym terminie"));
    }

    private User findClient(Long clientId) {
        User client = userRepository.findById(clientId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Nie znaleziono konta klienta"));
        if (client.getRole() != Role.CLIENT) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Wskazane konto nie należy do klienta");
        }
        return client;
    }

    private static String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    // Zamienia encję na DTO; dla gościa bez konta bierze imię i telefon z pól guestName/guestPhone.
    private AppointmentResponse mapToResponse(Appointment a) {
        User client = a.getClient();
        String clientName = (client != null) ? client.getFirstName() + " " + client.getLastName() : a.getGuestName();
        String clientPhone = (client != null) ? client.getPhone() : a.getGuestPhone();

        return new AppointmentResponse(
                a.getId(),
                a.getStartTime(),
                a.getEndTime(),
                a.getService().getDurationMinutes(),
                a.getStatus(),
                a.getService().getId(),
                a.getService().getName(),
                a.getPrice(),
                a.getBarber().getId(),
                a.getBarber().getFirstName() + " " + a.getBarber().getLastName(),
                clientName,
                clientPhone,
                a.getNotes()
        );
    }
}