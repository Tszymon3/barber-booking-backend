package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pl.uni.lodz.barberbooking.entity.SalonWorkingHours;

import java.time.DayOfWeek;
import java.util.Optional;

// Godziny otwarcia salonu dla każdego dnia tygodnia.
public interface SalonWorkingHoursRepository extends JpaRepository<SalonWorkingHours, Long> {
    Optional<SalonWorkingHours> findByDayOfWeek(DayOfWeek dayOfWeek);
}