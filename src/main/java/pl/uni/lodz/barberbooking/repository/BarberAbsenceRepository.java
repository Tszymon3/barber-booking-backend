package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pl.uni.lodz.barberbooking.entity.BarberAbsence;

import java.time.LocalDateTime;
import java.util.List;

// Zapytania o nieobecności i blokady czasu fryzjerów.
public interface BarberAbsenceRepository extends JpaRepository<BarberAbsence, Long> {

    // Nieobecności fryzjera, które nachodzą na podany przedział czasu.
    @Query("""
        SELECT ba FROM BarberAbsence ba
        WHERE ba.barber.id = :barberId
          AND ba.startDateTime < :endTime
          AND ba.endDateTime > :startTime
    """)
    List<BarberAbsence> findConflictingAbsences(
            @Param("barberId") Long barberId,
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime
    );

    @EntityGraph(attributePaths = "barber")
    List<BarberAbsence> findAllByBarberIdOrderByStartDateTimeAsc(Long barberId);

    @EntityGraph(attributePaths = "barber")
    List<BarberAbsence> findAllByOrderByStartDateTimeAsc();
}