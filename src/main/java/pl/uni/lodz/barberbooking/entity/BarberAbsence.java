package pl.uni.lodz.barberbooking.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

// Urlop, przerwa lub inna blokada czasu fryzjera — w tym czasie nie da się u niego zarezerwować wizyty.
@Entity
@Table(name = "barber_absences")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BarberAbsence {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "barber_id", nullable = false)
    private User barber;

    @Column(name = "start_date_time", nullable = false)
    private LocalDateTime startDateTime;

    @Column(name = "end_date_time", nullable = false)
    private LocalDateTime endDateTime;

    private String reason;
}