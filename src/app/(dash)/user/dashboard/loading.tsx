import { CarLoadingScreen } from "@/components/common/car-loading-screen";

export default function UserDashboardLoading() {
  return (
    <CarLoadingScreen
      fullScreen={false}
      message="Loading your account..."
      subtext="Preparing verification status and recent trips"
    />
  );
}
