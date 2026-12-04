package pl.uni.lodz.barberbooking.entity;

// Stan wizyty. Tylko anulowana (CANCELLED) zwalnia termin u fryzjera.
public enum AppointmentStatus {
    CONFIRMED,
    ARRIVED,
    IN_PROGRESS,
    COMPLETED,
    CANCELLED
}