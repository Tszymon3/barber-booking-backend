package pl.uni.lodz.barberbooking.config;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import pl.uni.lodz.barberbooking.entity.*;
import pl.uni.lodz.barberbooking.repository.*;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;

// Przy pierwszym starcie (pusta baza) wgrywa konta testowe, usługi, godziny salonu i grafiki fryzjerów.
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final BarberServiceRepository serviceRepository;
    private final SalonWorkingHoursRepository workingHoursRepository;
    private final BarberScheduleRepository scheduleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        // Jeśli są już jacyś użytkownicy, niczego nie nadpisujemy (bezpieczne dla trwałej bazy).
        if (userRepository.count() > 0) {
            return;
        }

        userRepository.save(User.builder()
                .firstName("Szef")
                .lastName("Salonu")
                .email("admin@barber.pl")
                .phone("500000001")
                .password(passwordEncoder.encode("admin123"))
                .role(Role.ADMIN)
                .build());

        User barber1 = userRepository.save(User.builder()
                .firstName("Jan")
                .lastName("Kowalski")
                .email("jan@barber.pl")
                .phone("500000002")
                .password(passwordEncoder.encode("barber123"))
                .role(Role.BARBER)
                .build());

        User barber2 = userRepository.save(User.builder()
                .firstName("Marek")
                .lastName("Nowak")
                .email("marek@barber.pl")
                .phone("500000003")
                .password(passwordEncoder.encode("barber123"))
                .role(Role.BARBER)
                .build());

        userRepository.save(User.builder()
                .firstName("Adam")
                .lastName("Kliencki")
                .email("klient@barber.pl")
                .phone("500000004")
                .password(passwordEncoder.encode("klient123"))
                .role(Role.CLIENT)
                .build());

        serviceRepository.saveAll(List.of(
                BarberService.builder()
                        .name("Strzyżenie męskie")
                        .description("Klasyczne strzyżenie + mycie głowy i stylizacja")
                        .category("Strzyżenie")
                        .price(new BigDecimal("80.00"))
                        .durationMinutes(30)
                        .build(),
                BarberService.builder()
                        .name("Combo (Włosy + Broda)")
                        .description("Kompleksowe strzyżenie włosów oraz trymowanie brody")
                        .category("Kombo")
                        .price(new BigDecimal("130.00"))
                        .durationMinutes(60)
                        .build(),
                BarberService.builder()
                        .name("Trymowanie brody")
                        .description("Nadanie kształtu, gorący ręcznik i olejek")
                        .category("Broda")
                        .price(new BigDecimal("60.00"))
                        .durationMinutes(30)
                        .build()
        ));

        for (DayOfWeek day : DayOfWeek.values()) {
            boolean isSunday = (day == DayOfWeek.SUNDAY);
            boolean isSaturday = (day == DayOfWeek.SATURDAY);

            workingHoursRepository.save(SalonWorkingHours.builder()
                    .dayOfWeek(day)
                    .openTime(isSunday ? null : LocalTime.of(9, 0))
                    .closeTime(isSunday ? null : (isSaturday ? LocalTime.of(15, 0) : LocalTime.of(19, 0)))
                    .closed(isSunday)
                    .build());

            for (User barber : List.of(barber1, barber2)) {
                scheduleRepository.save(BarberSchedule.builder()
                        .barber(barber)
                        .dayOfWeek(day)
                        .startTime(isSunday ? null : LocalTime.of(9, 0))
                        .endTime(isSunday ? null : (isSaturday ? LocalTime.of(15, 0) : LocalTime.of(19, 0)))
                        .dayOff(isSunday)
                        .build());
            }
        }

        System.out.println("=== PROTOTYP URUCHOMIONY! Konta testowe: admin@barber.pl / jan@barber.pl / marek@barber.pl / klient@barber.pl ===");
    }
}