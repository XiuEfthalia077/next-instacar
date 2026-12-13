import { CarLoadingScreen } from "@/components/common/car-loading-screen";

export default function SharedCalendarLoading() {
  return (
    <CarLoadingScreen
      fullScreen={false}
      message="Loading fleet calendar..."
      subtext="Syncing monthly bookings and vehicle schedules"
    />
  );
}
