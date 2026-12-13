import { CarLoadingScreen } from "@/components/common/car-loading-screen";

export default function StaffLoading() {
  return (
    <CarLoadingScreen
      fullScreen={false}
      message="Preparing staff workspace..."
      subtext="Loading branch bookings and customer desk"
    />
  );
}
