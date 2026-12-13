import { CarLoadingScreen } from "@/components/common/car-loading-screen";

export default function OperatorLoading() {
  return (
    <CarLoadingScreen
      fullScreen={false}
      message="Revving up your fleet portal..."
      subtext="Loading vehicles, trips, and operator earnings"
    />
  );
}
