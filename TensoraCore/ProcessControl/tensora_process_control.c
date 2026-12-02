/*
  tensora_process_control.exe suspend|resume|terminate <pid> [<pid> ...]

  Suspends or resumes each given process together with all of its descendant
  processes (solver wrappers such as python/cmd/mpiexec start the actual
  solver as a child). Used by run-control.js for the pause/continue buttons.

  Suspension uses NtSuspendProcess/NtResumeProcess, which freeze every thread
  of a process; nothing in the solver changes, so a paused calculation
  continues bit-for-bit identically after resume.

  Exit code: 0 when every listed root process was handled, 1 on usage errors,
  2 when some process could not be opened (it may have exited already).
  Prints the number of processes handled on stdout.
*/
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef LONG(NTAPI *NtProcessFn)(HANDLE);

#define MAX_PROCESSES 65536

typedef struct {
  DWORD pid;
  DWORD parent;
  FILETIME created;
} Entry;

static Entry entries[MAX_PROCESSES];
static int entryCount = 0;

static void snapshot(void) {
  entryCount = 0;
  HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (snap == INVALID_HANDLE_VALUE) return;
  PROCESSENTRY32W pe;
  pe.dwSize = sizeof(pe);
  if (Process32FirstW(snap, &pe)) {
    do {
      if (entryCount >= MAX_PROCESSES) break;
      entries[entryCount].pid = pe.th32ProcessID;
      entries[entryCount].parent = pe.th32ParentProcessID;
      memset(&entries[entryCount].created, 0, sizeof(FILETIME));
      HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pe.th32ProcessID);
      if (h) {
        FILETIME exitTime, kernelTime, userTime;
        GetProcessTimes(h, &entries[entryCount].created, &exitTime, &kernelTime, &userTime);
        CloseHandle(h);
      }
      entryCount++;
    } while (Process32NextW(snap, &pe));
  }
  CloseHandle(snap);
}

static int findEntry(DWORD pid) {
  for (int i = 0; i < entryCount; i++)
    if (entries[i].pid == pid) return i;
  return -1;
}

/* Collects pid and its descendants (breadth first). A child must have been
   created after its parent; this rejects stale parent ids that Windows reuses. */
static int collect(DWORD root, DWORD *out, int capacity) {
  int count = 0;
  int index = findEntry(root);
  if (index < 0) return 0;
  out[count++] = root;
  for (int head = 0; head < count; head++) {
    int parentIndex = findEntry(out[head]);
    for (int i = 0; i < entryCount && count < capacity; i++) {
      if (entries[i].parent != out[head] || entries[i].pid == out[head] || entries[i].pid == 0) continue;
      if (parentIndex >= 0 && CompareFileTime(&entries[i].created, &entries[parentIndex].created) < 0) continue;
      int seen = 0;
      for (int k = 0; k < count; k++)
        if (out[k] == entries[i].pid) { seen = 1; break; }
      if (!seen) out[count++] = entries[i].pid;
    }
  }
  return count;
}

/* Ends each process tree (deepest processes first). Works on suspended
   processes too, so a paused run never leaves frozen solvers behind. */
static int terminateTrees(int argc, char **argv) {
  static DWORD tree[MAX_PROCESSES];
  int handledCount = 0, failed = 0;
  snapshot();
  for (int a = 2; a < argc; a++) {
    DWORD root = (DWORD)strtoul(argv[a], NULL, 10);
    if (!root) continue;
    int n = collect(root, tree, MAX_PROCESSES);
    if (!n) failed = 1;
    for (int i = n - 1; i >= 0; i--) {
      HANDLE h = OpenProcess(PROCESS_TERMINATE, FALSE, tree[i]);
      if (!h) { if (i == 0) failed = 1; continue; }
      if (TerminateProcess(h, 1)) handledCount++;
      CloseHandle(h);
    }
  }
  printf("%d\n", handledCount);
  return failed ? 2 : 0;
}

int main(int argc, char **argv) {
  if (argc >= 3 && strcmp(argv[1], "terminate") == 0) return terminateTrees(argc, argv);
  if (argc < 3 || (strcmp(argv[1], "suspend") != 0 && strcmp(argv[1], "resume") != 0)) {
    fprintf(stderr, "usage: tensora_process_control suspend|resume|terminate <pid> [<pid> ...]\n");
    return 1;
  }
  int suspend = strcmp(argv[1], "suspend") == 0;
  HMODULE ntdll = GetModuleHandleW(L"ntdll.dll");
  NtProcessFn action = ntdll ? (NtProcessFn)GetProcAddress(ntdll, suspend ? "NtSuspendProcess" : "NtResumeProcess") : NULL;
  if (!action) {
    fprintf(stderr, "ntdll process control is unavailable\n");
    return 1;
  }
  static DWORD handled[MAX_PROCESSES];
  int handledCount = 0, failed = 0;
  /* Two passes while suspending: a process may start a child between the
     snapshot and its own suspension. */
  for (int pass = 0; pass < (suspend ? 2 : 1); pass++) {
    snapshot();
    for (int a = 2; a < argc; a++) {
      DWORD root = (DWORD)strtoul(argv[a], NULL, 10);
      if (!root) continue;
      static DWORD tree[MAX_PROCESSES];
      int n = collect(root, tree, MAX_PROCESSES);
      if (!n && pass == 0) failed = 1;
      for (int i = 0; i < n; i++) {
        int done = 0;
        for (int k = 0; k < handledCount; k++)
          if (handled[k] == tree[i]) { done = 1; break; }
        if (done) continue;
        HANDLE h = OpenProcess(PROCESS_SUSPEND_RESUME, FALSE, tree[i]);
        if (!h) { if (i == 0) failed = 1; continue; }
        action(h);
        CloseHandle(h);
        if (handledCount < MAX_PROCESSES) handled[handledCount++] = tree[i];
      }
    }
  }
  printf("%d\n", handledCount);
  return failed ? 2 : 0;
}
