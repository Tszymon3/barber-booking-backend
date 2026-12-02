package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pl.uni.lodz.barberbooking.entity.BarberSchedule;

import java.time.DayOfWeek;
import java.util.Optional;

// Stały tygodniowy grafik fryzjerów (godziny pracy w poszczególne dni tygodnia).
public interface BarberScheduleRepository extends JpaRepository<BarberSchedule, Long> {
    Optional<BarberSchedule> findByBarberIdAndDayOfWeek(Long barberId, DayOfWeek dayOfWeek);
}