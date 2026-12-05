import { API_URL } from "../config/api";

export async function fetchArrayFromApi(endpoint, errorMessage = "Erreur lors du chargement des données") {
  const response = await fetch(`${API_URL}${endpoint}`);
  const data = await response.json();

  if (!response.ok || !Array.isArray(data)) {
    throw new Error(errorMessage);
  }

  return data;
}

export async function loadCollectionIntoState(
  endpoint,
  setCollection,
  setLoading,
  errorMessage = "Erreur lors du chargement des données"
) {
  if (typeof setLoading === "function") {
    setLoading(true);
  }

  try {
    const data = await fetchArrayFromApi(endpoint, errorMessage);
    setCollection(data);
    return data;
  } catch {
    setCollection([]);
    return [];
  } finally {
    if (typeof setLoading === "function") {
      setLoading(false);
    }
  }
}

export const loadClassesIntoState = (setClasses, setLoadingClasses) =>
  loadCollectionIntoState("/classes", setClasses, setLoadingClasses, "Erreur lors du chargement des classes");

export const loadTeachersIntoState = (setTeachers, setLoadingTeachers) =>
  loadCollectionIntoState("/teachers", setTeachers, setLoadingTeachers, "Erreur lors du chargement des enseignants");

export const loadStudentsIntoState = (setStudents, setLoadingStudents) =>
  loadCollectionIntoState("/students", setStudents, setLoadingStudents, "Erreur lors du chargement des élèves");

export const loadActivitiesIntoState = (setActivities, setLoadingActivities) =>
  loadCollectionIntoState("/activities", setActivities, setLoadingActivities, "Erreur lors du chargement des activités");

export const fetchStudents = () => fetchArrayFromApi("/students", "Erreur lors du chargement des élèves");
export function buildResultsEndpoint(filters = {}) {
  if (!filters || typeof filters !== "object") {
    return "/results";
  }

  const params = new URLSearchParams();

  if (filters.classId !== undefined && filters.classId !== null && String(filters.classId).trim() !== "") {
    params.set("classId", String(filters.classId).trim());
  }
  if (filters.studentId !== undefined && filters.studentId !== null && String(filters.studentId).trim() !== "") {
    params.set("studentId", String(filters.studentId).trim());
  }
  if (filters.activityId !== undefined && filters.activityId !== null && String(filters.activityId).trim() !== "") {
    params.set("activityId", String(filters.activityId).trim());
  }
  if (filters.groupId !== undefined && filters.groupId !== null && String(filters.groupId).trim() !== "") {
    params.set("groupId", String(filters.groupId).trim());
  }
  if (filters.includeGameState === false) {
    params.set("includeGameState", "false");
  } else if (filters.includeGameState === true) {
    params.set("includeGameState", "true");
  }

  const queryString = params.toString();
  return queryString ? `/results?${queryString}` : "/results";
}

export const fetchResults = (filters = {}) =>
  fetchArrayFromApi(buildResultsEndpoint(filters), "Erreur lors du chargement des résultats");

export const fetchGroupsByClass = async (classId) => {
  if (!classId) {
    return [];
  }

  return fetchArrayFromApi(
    `/groups?class_id=${encodeURIComponent(classId)}`,
    "Erreur lors du chargement des groupes"
  );
};
