# Studio contributor guide

- Keep the Compute SDK and its operation contracts the single algorithm source.
  Do not add alternate mesh/texture solvers or commit generated binaries.
- Build the local Studio fixture without CueMesh. External apps, privilege changes,
  installation, remote execution and grants must use the approved CueMesh provider
  contracts; no standalone app registry, resolver or scheduler here.
- Preserve editable recipe identity, explicit revision preconditions and separate
  generated artifacts from app environment identity. Do not silently overwrite host
  projects or advertise unverified capabilities.
- Use the pinned npm/Compute inputs, unit tests, and real browser/native evidence.
  Distinguish a work-budget stop from target reached and report all untested hosts.
