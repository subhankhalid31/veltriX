import { useEffect, useState } from "react";
import api from "../api/client";

export default function useCrimes() {
  const [crimes, setCrimes] = useState([]);
  useEffect(() => {
    api.get("/crimes").then((r) => setCrimes(r.data)).catch(() => setCrimes([]));
  }, []);
  return crimes;
}
