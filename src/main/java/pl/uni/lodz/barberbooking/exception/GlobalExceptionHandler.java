package pl.uni.lodz.barberbooking.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

// Zamienia wszystkie błędy na jeden, prosty format JSON z polskim komunikatem w polu "message".
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    public record ErrorResponse(
            LocalDateTime timestamp,
            int status,
            String message,
            Map<String, String> errors
    ) {}

    // Błędy biznesowe rzucane celowo w serwisach (np. zajęty termin, brak uprawnień do wizyty).
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorResponse> handleApiException(ApiException ex) {
        return build(ex.getStatus(), ex.getMessage(), null);
    }

    // Źle wypełnione pola w JSON-ie — zwraca listę pól z opisem, co poprawić.
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidationException(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            fieldErrors.put(error.getField(), error.getDefaultMessage());
        }
        return build(HttpStatus.BAD_REQUEST, "Błąd walidacji danych", fieldErrors);
    }

    // Uszkodzony JSON albo zły format daty w treści zapytania.
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadableBody(HttpMessageNotReadableException ex) {
        return build(HttpStatus.BAD_REQUEST,
                "Niepoprawny format danych. Sprawdź JSON i format dat (np. 2026-12-03T10:00:00)", null);
    }

    // Zła wartość parametru w adresie, np. date=03-12-2026 zamiast date=2026-12-03.
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return build(HttpStatus.BAD_REQUEST,
                "Niepoprawna wartość parametru '" + ex.getName() + "' (daty podawaj jako RRRR-MM-DD)", null);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> handleMissingParam(MissingServletRequestParameterException ex) {
        return build(HttpStatus.BAD_REQUEST, "Brakuje wymaganego parametru '" + ex.getParameterName() + "'", null);
    }

    // Zalogowany użytkownik ma złą rolę (np. klient próbuje otworzyć grafik salonu).
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        return build(HttpStatus.FORBIDDEN, "Brak uprawnień do wykonania tej operacji", null);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthentication(AuthenticationException ex) {
        return build(HttpStatus.UNAUTHORIZED, "Brak autoryzacji — zaloguj się ponownie", null);
    }

    // Np. dwie rejestracje na ten sam e-mail w tej samej chwili.
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrity(DataIntegrityViolationException ex) {
        return build(HttpStatus.CONFLICT, "Operacja koliduje z istniejącymi danymi (np. taki rekord już istnieje)", null);
    }

    // Wszystko inne: standardowe błędy Springa (404, 405, 415) zachowują swój status, reszta to 500.
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleOther(Exception ex) {
        if (ex instanceof org.springframework.web.ErrorResponse springError) {
            HttpStatus status = HttpStatus.resolve(springError.getStatusCode().value());
            if (status == null) {
                status = HttpStatus.BAD_REQUEST;
            }
            return build(status, messageFor(status), null);
        }
        log.error("Nieoczekiwany błąd serwera", ex);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Wystąpił nieoczekiwany błąd serwera", null);
    }

    private static String messageFor(HttpStatus status) {
        return switch (status) {
            case NOT_FOUND -> "Nie znaleziono podanego adresu";
            case METHOD_NOT_ALLOWED -> "Ta metoda HTTP nie jest obsługiwana pod tym adresem";
            case UNSUPPORTED_MEDIA_TYPE -> "Nieobsługiwany format danych — wyślij JSON (Content-Type: application/json)";
            default -> "Niepoprawne zapytanie";
        };
    }

    private static ResponseEntity<ErrorResponse> build(HttpStatus status, String message, Map<String, String> errors) {
        return ResponseEntity.status(status)
                .body(new ErrorResponse(LocalDateTime.now(), status.value(), message, errors));
    }
}