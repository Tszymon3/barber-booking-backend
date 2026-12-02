package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pl.uni.lodz.barberbooking.entity.Appointment;

import java.time.LocalDateTime;
import java.util.List;

// Zapytania o wizyty. @EntityGraph od razu dociąga usługę, fryzjera i klienta (bez dodatkowych zapytań na każdą wizytę).
public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    // Aktywne (nieanulowane) wizyty fryzjera, które nachodzą na podany przedział czasu.
    @Query("""
        SELECT a FROM Appointment a
        WHERE a.barber.id = :barberId
          AND a.status <> pl.uni.lodz.barberbooking.entity.AppointmentStatus.CANCELLED
          AND a.startTime < :endTime
          AND a.endTime > :startTime
    """)
    List<Appointment> findConflictingAppointments(
            @Param("barberId") Long barberId,
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime
    );

    @EntityGraph(attributePaths = {"service", "barber", "client"})
    List<Appointment> findAllByClientIdOrderByStartTimeDesc(Long clientId);

    // Wizyty jednego fryzjera zaczynające się w przedziale [from, to), od najwcześniejszej.
    @EntityGraph(attributePaths = {"service", "barber", "client"})
    @Query("""
        SELECT a FROM Appointment a
        WHERE a.barber.id = :barberId
          AND a.startTime >= :from
          AND a.startTime < :to
        ORDER BY a.startTime ASC
    """)
    List<Appointment> findBarberAppointmentsInRange(
            @Param("barberId") Long barberId,
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to
    );

    // Wizyty wszystkich fryzjerów zaczynające się w przedziale [from, to), od najwcześniejszej.
    @EntityGraph(attributePaths = {"service", "barber", "client"})
    @Query("""
        SELECT a FROM Appointment a
        WHERE a.startTime >= :from
          AND a.startTime < :to
        ORDER BY a.startTime ASC
    """)
    List<Appointment> findAllAppointmentsInRange(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to
    );
}