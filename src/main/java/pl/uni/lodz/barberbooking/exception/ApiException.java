package pl.uni.lodz.barberbooking.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

// Błąd biznesowy z kodem HTTP i polskim komunikatem — rzucany w serwisach, zamieniany na JSON przez GlobalExceptionHandler.
@Getter
public class ApiException extends RuntimeException {
    private final HttpStatus status;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }
}