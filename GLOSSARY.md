# HCGA Portal

The portal where employees at a mining jobsite ask Human Capital and General Affairs for help and follow the result.

## Language

**Request**:
One thing an employee asks HC or GA to do. It has a number such as `GA-00012`.
_Avoid_: ticket, case, order

**Unit**:
The side of HCGA that handles a request: HC or GA.
_Avoid_: area, department (that is where the requester works)

**HC request**:
A request about a person's employment, such as payroll or leave. Only the requester, its PIC and a GL for HC can read it.

**Category**:
The kind of work within a unit, such as Cleaning. It sets the target and the route.
_Avoid_: type

**Service**:
An entry in the portal's menu. HC Support and GA Support take requests here. The others open a linked system.

**Linked system**:
Room Reservation (CICO), Meals or Site In/Out. The portal opens it and never replaces it.

**Requester**:
The person who sent a request, whatever their role.

**PIC**:
The person responsible for doing the work on a request.
_Avoid_: assignee, handler

**GL**:
A group leader who assigns and rejects requests for HC, GA or both.
_Avoid_: supervisor, manager

**Administrator**:
Manages accounts, categories, links and announcements. Can't read other people's requests.

**Direct route**:
A category that goes straight to its default PIC without waiting for the GL.

**Target**:
When a request should be resolved, counted in calendar days from when it was sent.
_Avoid_: SLA, deadline

**Overdue**:
Past its target and not yet resolved.

**Resolved**:
The PIC says the work is done. The requester hasn't confirmed yet.

**Closed**:
The requester confirmed the result, or 14 days passed without a reply.

**Finished**:
Closed or rejected.
