package pl.uni.lodz.barberbooking.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import pl.uni.lodz.barberbooking.entity.Role;

// Dane wysyłane i zwracane przy rejestracji oraz logowaniu.
public class AuthDtos {

    // "phoneNumber" przyjmujemy jako zapasową nazwę pola "phone" (zgodność ze starszą wersją frontendu).
    public record RegisterRequest(
            @NotBlank(message = "Imię jest wymagane") String firstName,
            @NotBlank(message = "Nazwisko jest wymagane") String lastName,
            @NotBlank(message = "Email jest wymagany") @Email(message = "Niepoprawny format email") String email,
            @JsonAlias("phoneNumber") @NotBlank(message = "Numer telefonu jest wymagany") String phone,
            @NotBlank(message = "Hasło jest wymagane") @Size(min = 6, message = "Hasło musi mieć min. 6 znaków") String password
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Email jest wymagany") @Email(message = "Niepoprawny format email") String email,
            @NotBlank(message = "Hasło jest wymagane") String password
    ) {}

    public record AuthResponse(
            String token,
            Long userId,
            String firstName,
            String lastName,
            String email,
            Role role
    ) {}
}