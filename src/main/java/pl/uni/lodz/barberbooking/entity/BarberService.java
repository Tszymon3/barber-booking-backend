package pl.uni.lodz.barberbooking.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

// Usługa z cennika salonu (np. strzyżenie) z kategorią, ceną i czasem trwania.
@Entity
@Table(name = "services")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BarberService {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private String description;

    @Column(nullable = false)
    private String category;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;
}