package pl.uni.lodz.barberbooking.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pl.uni.lodz.barberbooking.entity.Role;
import pl.uni.lodz.barberbooking.entity.User;

import java.util.List;
import java.util.Optional;

// Konta użytkowników (klienci, fryzjerzy, admin).
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    List<User> findAllByRole(Role role);
}