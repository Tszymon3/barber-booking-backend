package pl.uni.lodz.barberbooking.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import pl.uni.lodz.barberbooking.dto.AuthDtos.*;
import pl.uni.lodz.barberbooking.entity.Role;
import pl.uni.lodz.barberbooking.entity.User;
import pl.uni.lodz.barberbooking.exception.ApiException;
import pl.uni.lodz.barberbooking.repository.UserRepository;
import pl.uni.lodz.barberbooking.security.JwtService;

import java.util.Locale;

// Rejestracja nowych klientów i logowanie — w obu przypadkach zwraca token JWT.
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    // Zakłada konto klienta (rola zawsze CLIENT) i od razu go loguje.
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Użytkownik z takim adresem e-mail już istnieje");
        }

        User user = User.builder()
                .firstName(request.firstName().trim())
                .lastName(request.lastName().trim())
                .email(email)
                .phone(request.phone().trim())
                .password(passwordEncoder.encode(request.password()))
                .role(Role.CLIENT)
                .build();

        return toAuthResponse(userRepository.save(user));
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(request.email()))
                .filter(u -> passwordEncoder.matches(request.password(), u.getPassword()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Nieprawidłowy e-mail lub hasło"));

        return toAuthResponse(user);
    }

    // E-mail zapisujemy małymi literami, żeby „Jan@x.pl” i „jan@x.pl” były tym samym kontem.
    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private AuthResponse toAuthResponse(User user) {
        return new AuthResponse(
                jwtService.generateToken(user),
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getEmail(),
                user.getRole()
        );
    }
}