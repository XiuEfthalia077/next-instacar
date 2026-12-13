import { CarLoadingScreen } from "@/components/common/car-loading-screen";

export default function OperatorBookingsLoading() {
  return (
    <CarLoadingScreen
      fullScreen={false}
      message="Loading vehicle reservations..."
      subtext="Syncing your fleet schedule and profit share"
    />
  );
}
