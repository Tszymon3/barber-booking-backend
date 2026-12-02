package pl.uni.lodz.barberbooking.entity;

// Stan wizyty. Anulowana (CANCELLED) zwalnia termin u fryzjera.
public enum AppointmentStatus {
    CONFIRMED,
    CANCELLED,
    COMPLETED
}