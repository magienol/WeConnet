import { useState } from "react";
import { syncData } from "../../api/syncService";

const SyncManager = () => {
  const [autoSync, setAutoSync] = useState(false);

  return (
    <section>
      <h3>Synchronization</h3>
      <button onClick={syncData}>Manual Sync</button>
      <label>
        <input type="checkbox" checked={autoSync} onChange={() => setAutoSync(!autoSync)} />
        Enable Auto Sync
      </label>
    </section>
  );
};

export default SyncManager;
