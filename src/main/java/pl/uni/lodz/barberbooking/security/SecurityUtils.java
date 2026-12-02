package pl.uni.lodz.barberbooking.security;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import pl.uni.lodz.barberbooking.entity.User;
import pl.uni.lodz.barberbooking.exception.ApiException;

// Wyciąga aktualnie zalogowanego użytkownika (wstawionego do kontekstu przez filtr JWT).
public final class SecurityUtils {

    private SecurityUtils() {
    }

    public static User currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof User user) {
            return user;
        }
        throw new ApiException(HttpStatus.UNAUTHORIZED, "Brak autoryzacji — zaloguj się ponownie");
    }
}
