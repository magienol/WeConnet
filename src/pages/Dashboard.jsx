import Header from "../components/common/Header";
import ODKLogin from "../components/auth/ODKLogin";
import DataElementMapping from "../components/mapping/DataElementMapping";
import LocationMapping from "../components/mapping/LocationMapping";
import SyncManager from "../components/sync/SyncManager";

const Dashboard = () => {
  return (
    <>
      <Header />
      <ODKLogin onAuth={() => {}} />
      <DataElementMapping />
      <LocationMapping />
      <SyncManager />
    </>
  );
};

export default Dashboard;
