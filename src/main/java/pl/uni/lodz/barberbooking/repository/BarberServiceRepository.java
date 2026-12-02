package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pl.uni.lodz.barberbooking.entity.BarberService;

// Katalog usług salonu (strzyżenie, broda itd.).
public interface BarberServiceRepository extends JpaRepository<BarberService, Long> {
}