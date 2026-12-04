let allApplications = [];
let filteredApplications = [];
let currentPage = 1;
const itemsPerPage = 5; // Pwedeng baguhin kung ilang rows ang gusto mo bawat page

document.addEventListener("DOMContentLoaded", async () => {
    // 1. Load Shared Components
    if (typeof loadTopbar === "function") {
        await loadTopbar({
            title: "Adoption Application",
            subtitle: "Review and Manage Adoption application from potential adopters"
        });
    }
    if (typeof loadSidebar === "function") {
        await loadSidebar("dashboard");
    }

    await fetchAdoptionApplications();
     await fetchReturnPetRequests();

    // 3. Search & Filter Event Listeners
    document.getElementById("searchInput")?.addEventListener("input", filterAndRenderTable);
    document.getElementById("statusFilter")?.addEventListener("change", function () {
        const cancelledBy = document.getElementById("cancelledByFilter");
        if (cancelledBy) {
            cancelledBy.classList.toggle("hidden", this.value !== "CANCELLED");
            if (this.value !== "CANCELLED") cancelledBy.value = "ALL"; // reset when leaving
        }
        filterAndRenderTable();
    });
    document.getElementById("cancelledByFilter")?.addEventListener("change", filterAndRenderTable);

    const params = new URLSearchParams(window.location.search);
        const applicationId = params.get("application_id");

        if (applicationId) {
         viewApplicationDetails(applicationId);
    }

    // Adoption Management Tabs
    const adoptionTab = document.getElementById("adoptionApplicationsTab");
    const returnRequestsTab = document.getElementById("returnPetRequestsTab");
    const qualificationsTab = document.getElementById("qualificationChecklistTab");

    const adoptionPanel = document.getElementById("adoptionApplicationsPanel");
    const returnRequestsPanel = document.getElementById("returnPetRequestsPanel");
    const qualificationsPanel = document.getElementById("qualificationChecklistPanel");

    function switchAdoptionTab(activeTab) {
        // const showAdoption = activeTab === "adoption";

        // adoptionPanel.classList.toggle("hidden", !showAdoption);
        // returnRequestsPanel.classList.toggle("hidden", showAdoption);

        // adoptionTab.setAttribute("aria-selected", String(showAdoption));
        // returnRequestsTab.setAttribute("aria-selected", String(!showAdoption));

        // adoptionTab.classList.toggle("border-blue-600", showAdoption);
        // adoptionTab.classList.toggle("text-blue-600", showAdoption);
        // adoptionTab.classList.toggle("border-transparent", !showAdoption);
        // adoptionTab.classList.toggle("text-gray-500", !showAdoption);

        // returnRequestsTab.classList.toggle("border-blue-600", !showAdoption);
        // returnRequestsTab.classList.toggle("text-blue-600", !showAdoption);
        // returnRequestsTab.classList.toggle("border-transparent", showAdoption);
        // returnRequestsTab.classList.toggle("text-gray-500", showAdoption);
        const tabs = [
        {
            tab: adoptionTab,
            panel: adoptionPanel,
            key: "adoption"
        },
        {
            tab: returnRequestsTab,
            panel: returnRequestsPanel,
            key: "returns"
        },
        {
            tab: qualificationsTab,
            panel: qualificationsPanel,
            key: "qualifications"
        }
        ];

        tabs.forEach(({ tab, panel, key }) => {
            if (!tab || !panel) return;

            const isActive = activeTab === key;

            panel.classList.toggle("hidden", !isActive);

            tab.setAttribute("aria-selected", String(isActive));

            tab.classList.toggle("border-blue-600", isActive);
            tab.classList.toggle("text-blue-600", isActive);
            tab.classList.toggle("border-transparent", !isActive);
            tab.classList.toggle("text-gray-500", !isActive);
        });
    }

    if (adoptionTab && returnRequestsTab && qualificationsTab && adoptionPanel && returnRequestsPanel && qualificationsPanel) {
        adoptionTab.addEventListener("click", () => {
            switchAdoptionTab("adoption");
        });

        returnRequestsTab.addEventListener("click", async () => {
            switchAdoptionTab("returns");
            await fetchReturnPetRequests();
        });

        qualificationsTab.addEventListener("click", () => {
            switchAdoptionTab("qualifications");
        });

        // Open the correct tab based on the URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        const requestedTab = urlParams.get("tab");

        if (requestedTab === "returns") {
            switchAdoptionTab("returns");
            fetchReturnPetRequests();
        } else if (requestedTab === "qualifications") {
            switchAdoptionTab("qualifications");
        } else {
            // Set the default active tab
            switchAdoptionTab("adoption");
        }
    }
});


/* ==========================================
   QUALIFICATION CHECKLIST SECTION MANAGER
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("qualificationSectionModal");
    const addSectionBtn = document.getElementById("addQualificationSectionBtn");
    const closeBtn = document.getElementById("closeQualificationSectionModalBtn");
    const cancelBtn = document.getElementById("cancelQualificationSectionBtn");
    const addItemBtn = document.getElementById("addQualificationItemBtn");
    const saveBtn = document.getElementById("saveQualificationSectionBtn");

    const titleInput = document.getElementById("qualificationSectionTitle");
    const itemsContainer = document.getElementById("qualificationItemsEditor");
    const sectionsContainer = document.getElementById("qualificationSectionsContainer");

    if (!modal || !addSectionBtn || !itemsContainer || !sectionsContainer) {
        console.error("Qualification checklist elements not found.");
        return;
    }

    let editingSectionIndex = null;

    const defaultQualificationChecklistSections = [
        {
            title: "1. Financial Readiness",
            items: [
                { id: "food_expenses", label: "Can provide regular food and clean drinking water." },
                { id: "vet_expenses", label: "Has considered routine veterinary care and emergency expenses." },
                { id: "basic_supplies", label: "Can provide essential supplies for the pet." }
            ]
        },
        {
            title: "2. Living Environment and Safety",
            items: [
                { id: "living_permission", label: "Has permission to keep a pet where they live, when applicable." },
                { id: "safe_space", label: "Can provide a safe and suitable living space." },
                { id: "hazards", label: "Has considered potential household hazards and escape risks." }
            ]
        },
        {
            title: "3. Pet-Care Knowledge",
            items: [
                { id: "basic_care", label: "Understands the pet's basic feeding, hygiene, and care needs." },
                { id: "healthcare", label: "Understands the importance of vaccinations and veterinary checkups." },
                { id: "behavior", label: "Understands that pets may need training, patience, and adjustment time." }
            ]
        },
        {
            title: "4. Existing or Previous Pet Experience",
            items: [
                { id: "experience", label: "Has discussed any relevant previous or current pet-care experience." },
                { id: "first_time_support", label: "If a first-time adopter, has considered available guidance and support." }
            ]
        },
        {
            title: "5. Time and Long-Term Commitment",
            items: [
                { id: "daily_time", label: "Can provide sufficient time, attention, and daily care." },
                { id: "long_term", label: "Understands the long-term responsibility of pet ownership." },
                { id: "backup_care", label: "Has considered who can care for the pet during absences or emergencies." }
            ]
        },
        {
            title: "6. Animal Welfare and Handling",
            items: [
                { id: "humane_handling", label: "Demonstrates understanding of humane and responsible handling." },
                { id: "welfare", label: "Understands the importance of the pet's safety and welfare." },
                { id: "adjustment", label: "Is prepared to allow the pet time to adjust to a new home." }
            ]
        },
        {
            title: "7. Pet-Specific Readiness",
            items: [
                { id: "specific_needs", label: "Has considered this pet's known needs, age, and behavior." },
                { id: "household_fit", label: "Has considered compatibility with household members and other pets, if applicable." }
            ]
        },
        {
            title: "8. Adopter Behavior and Personality",
            items: [
                { id: "patience_understanding", label: "Shows willingness to be patient while the pet adjusts to its new home." },
                { id: "animal_behavior_approach", label: "Has considered humane ways to respond to unwanted behavior, fear, or adjustment difficulties." },
                { id: "realistic_expectations", label: "Has realistic expectations about pet ownership, training, and the pet's adjustment period." },
                { id: "lifestyle_compatibility", label: "Has a lifestyle and activity level compatible with this pet's needs." }
            ]
        },
        {
            title: "9. Health-Related Considerations and Pet-Care Planning",
            items: [
                { id: "care_continuity", label: "Has a plan to maintain the pet's daily care if temporarily unable to provide it." },
                { id: "support_arrangements", label: "Has considered trusted support or alternative caregiving arrangements when needed." },
                { id: "care_support_needs", label: "Has considered any assistance or arrangements needed to provide consistent care for the pet." }
            ]
        }
    ];

    window.qualificationChecklistSections = [];
    
    // Open modal
    function openSectionModal(index = null) {
        editingSectionIndex = index;
        itemsContainer.innerHTML = "";

        if (index !== null) {
            const section = window.qualificationChecklistSections[index];

            titleInput.value = section.title;
            document.getElementById("qualificationSectionModalTitle").textContent =
                "Edit Qualification Section";

            section.items.forEach(item => {
                addQualificationItem(item.label);
            });
        } else {
            titleInput.value = "";
            document.getElementById("qualificationSectionModalTitle").textContent =
                "Add Qualification Section";

            addQualificationItem();
        }

        modal.classList.remove("hidden");
        document.body.style.overflow = "hidden";
        titleInput.focus();
    }

    // Close modal
    function closeSectionModal() {
        modal.classList.add("hidden");
        document.body.style.overflow = "";
        itemsContainer.innerHTML = "";
        titleInput.value = "";
        editingSectionIndex = null;
    }

    // Add an item input
    function addQualificationItem(value = "") {
        const wrapper = document.createElement("div");
        wrapper.className = "flex items-start gap-2";

        const input = document.createElement("textarea");
        input.rows = 2;
        input.maxLength = 500;
        input.value = value;
        input.placeholder = "Enter a qualification requirement...";
        input.className =
            "flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className =
            "w-10 h-10 rounded-lg text-red-500 hover:bg-red-50";
        removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        removeBtn.title = "Remove item";

        removeBtn.addEventListener("click", () => {
            wrapper.remove();
        });

        wrapper.appendChild(input);
        wrapper.appendChild(removeBtn);
        itemsContainer.appendChild(wrapper);
    }

    // Display sections
    function renderManagedSections() {
        sectionsContainer.innerHTML = "";

        if (window.qualificationChecklistSections.length === 0) {
            sectionsContainer.innerHTML = `
                <p class="text-center text-gray-400 py-8">
                    No qualification sections yet.
                </p>
            `;
            return;
        }

        window.qualificationChecklistSections.forEach((section, index) => {
            const card = document.createElement("div");

            card.id = `qualification-section-${index}`;
            card.tabIndex = -1;

            card.className =
                "border border-gray-200 rounded-xl p-4 space-y-3";

            const header = document.createElement("div");
            header.className =
                "flex items-center justify-between gap-3";

            const heading = document.createElement("h3");
            heading.className = "font-semibold text-gray-800";
            heading.textContent = section.title;

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className =
                "text-sm text-blue-600 hover:text-blue-800 font-medium";
            editBtn.innerHTML = '<i class="fa-solid fa-pen mr-1"></i>Edit';

            editBtn.addEventListener("click", () => {
                openSectionModal(index);
            });

            const actions = document.createElement("div");
            actions.className = "flex items-center gap-3";

            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className =
                "text-sm text-red-600 hover:text-red-800 font-medium";
            deleteBtn.innerHTML = '<i class="fa-solid fa-trash mr-1"></i>Delete';

            deleteBtn.addEventListener("click", async () => {
                const result = await Swal.fire({
                    icon: "warning",
                    title: "Delete Section?",
                    text: "Are you sure you want to delete this qualification section?",
                    showCancelButton: true,
                    confirmButtonText: "Yes, Delete",
                    cancelButtonText: "Cancel",
                    confirmButtonColor: "#DC2626"
                });

                if (!result.isConfirmed) return;

                const previousSections = JSON.parse(
                    JSON.stringify(window.qualificationChecklistSections)
                );

                window.qualificationChecklistSections.splice(index, 1);

                try {
                    const response = await fetch("/org/qualification-checklist", {
                        method: "PUT",
                        credentials: "include",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            checklist_data: window.qualificationChecklistSections
                        })
                    });

                    const data = await response.json();

                    if (!response.ok || !data.success) {
                        throw new Error(data.message || "Failed to delete section.");
                    }

                    renderManagedSections();

                    Swal.fire({
                        icon: "success",
                        title: "Section Deleted",
                        text: "The qualification section has been deleted."
                    });

                } catch (error) {
                    window.qualificationChecklistSections = previousSections;

                    console.error("Error deleting qualification section:", error);

                    Swal.fire({
                        icon: "error",
                        title: "Delete Failed",
                        text: "Unable to delete this section. Please try again."
                    });
                }
            });

            actions.appendChild(editBtn);
            actions.appendChild(deleteBtn);

            header.appendChild(heading);
            header.appendChild(actions);

            const itemList = document.createElement("ul");
            itemList.className =
                "list-disc pl-6 space-y-1 text-sm text-gray-600";

            section.items.forEach(item => {
                const li = document.createElement("li");
                li.textContent = item.label;
                itemList.appendChild(li);
            });

            card.appendChild(header);
            card.appendChild(itemList);
            sectionsContainer.appendChild(card);
        });
    }

    // Add Section button
    addSectionBtn.addEventListener("click", () => {
        openSectionModal();
    });

    // Add Item button
    addItemBtn?.addEventListener("click", () => {
        addQualificationItem();
    });

    // Close buttons
    closeBtn?.addEventListener("click", closeSectionModal);
    cancelBtn?.addEventListener("click", closeSectionModal);

    // Save Section to Database
    saveBtn?.addEventListener("click", async () => {
        const sectionTitle = titleInput.value.trim();

        const itemInputs = itemsContainer.querySelectorAll("textarea");
        const items = [];

        itemInputs.forEach(input => {
            const label = input.value.trim();

            if (label) {
                items.push({
                    id: "qualification_" + Date.now() + "_" + items.length,
                    label
                });
            }
        });

        if (!sectionTitle) {
            Swal.fire({
                icon: "warning",
                title: "Missing Section Title",
                text: "Please enter a section title.",
                didOpen: () => {
                    const swalContainer = document.querySelector(".swal2-container");

                    if (swalContainer) {
                        swalContainer.style.zIndex = "20000";
                    }
                }
            });
            return;
        }

        if (items.length === 0) {
            Swal.fire({
                icon: "warning",
                title: "No Qualifications",
                text: "Please add at least one qualification item.",
                didOpen: () => {
                    const swalContainer = document.querySelector(".swal2-container");

                    if (swalContainer) {
                        swalContainer.style.zIndex = "20000";
                    }
                }
            });
            return;
        }

        const sectionData = {
            title: sectionTitle,
            items
        };

        const previousSections = JSON.parse(
            JSON.stringify(window.qualificationChecklistSections)
        );

        if (editingSectionIndex !== null) {
            // Preserve existing item IDs when editing.
            const oldItems = window.qualificationChecklistSections[editingSectionIndex].items;

            sectionData.items = items.map((item, index) => ({
                ...item,
                id: oldItems[index]?.id || item.id
            }));

            window.qualificationChecklistSections[editingSectionIndex] = sectionData;
        } else {
            window.qualificationChecklistSections.push(sectionData);
        }

        try {
            saveBtn.disabled = true;

            const response = await fetch("/org/qualification-checklist", {
                method: "PUT",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    checklist_data: window.qualificationChecklistSections
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Failed to save qualification checklist.");
            }

            renderManagedSections();
            closeSectionModal();

            await Swal.fire({
                icon: "success",
                title: "Section Saved",
                text: "The qualification checklist has been saved successfully.",
                confirmButtonColor: "#2563EB"
            });

        } catch (error) {
            window.qualificationChecklistSections = previousSections;

            console.error("Error saving qualification checklist:", error);

            Swal.fire({
                icon: "error",
                title: "Save Failed",
                text: "Unable to save the qualification checklist. Please try again."
            });

        } finally {
            saveBtn.disabled = false;
        }
    });
    
    // Load Organization's Master Qualification Checklist
    async function loadQualificationChecklist() {
        try {
            const response = await fetch("/org/qualification-checklist", {
                method: "GET",
                credentials: "include",
                headers: {
                    "Accept": "application/json"
                }
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Failed to load qualification checklist.");
            }

            if (Array.isArray(data.checklist)) {
                // Load the organization's saved checklist
                window.qualificationChecklistSections = data.checklist;
            } else {
                // First-time setup: use the 9 default sections
                window.qualificationChecklistSections = JSON.parse(
                    JSON.stringify(defaultQualificationChecklistSections)
                );

                // Save defaults to the database
                const saveResponse = await fetch("/org/qualification-checklist", {
                    method: "PUT",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        checklist_data: window.qualificationChecklistSections
                    })
                });

                const saveData = await saveResponse.json();

                if (!saveResponse.ok || !saveData.success) {
                    throw new Error(saveData.message || "Failed to save default checklist.");
                }
            }

            renderManagedSections();

        } catch (error) {
            console.error("Error loading qualification checklist:", error);

            Swal.fire({
                icon: "error",
                title: "Unable to Load Checklist",
                text: "Please refresh the page and try again."
            });
        }
    }

    // Initial display
    loadQualificationChecklist();

});

async function fetchAdoptionApplications() {
    const tableBody = document.getElementById("applicationsTableBody");

    try {
        const response = await fetch("/api/organization/applications", {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            credentials: "include"
        });
        
        if (!response.ok) throw new Error("Failed to load applications");

        allApplications = await response.json();

        // Dynamic count update para sa cards
        updateStatCards(allApplications);

        // Render table rows
        filterAndRenderTable();

    } catch (error) {
        console.error("Error fetching adoption applications:", error);
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" class="py-8 text-center text-red-500 font-medium">
                    <i class="fa-solid fa-triangle-exclamation text-xl mb-1 block"></i>
                    Failed to fetch data. Please try again.
                </td>
            </tr>
        `;
    }
}

let returnPetRequests = [];
let returnCurrentPage = 1;
const returnItemsPerPage = 5;

async function fetchReturnPetRequests() {
    const tableBody = document.getElementById("returnRequestsTableBody");
    const countBadge = document.getElementById("returnRequestCount");
    
    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="4" class="px-5 py-8 text-center text-gray-500">
                Loading return pet requests...
            </td>
        </tr>
    `;

    try {
        const response = await fetch("/org/return-requests", {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Failed to load return pet requests.");
        }

        console.log("Return pet requests response:", data);

        // Temporary: inspect the actual response structure first.
        const requests = Array.isArray(data)
            ? data
            : data.requests || data.returnRequests || data.data || [];
        
        returnPetRequests = requests;
        returnCurrentPage = 1;

        const totalItems = requests.length;
        const totalPages = Math.ceil(totalItems / returnItemsPerPage);

        if (returnCurrentPage > totalPages) {
            returnCurrentPage = Math.max(1, totalPages);
        }

        const startIndex = (returnCurrentPage - 1) * returnItemsPerPage;
        const endIndex = Math.min(startIndex + returnItemsPerPage, totalItems);

        const currentRequests = requests.slice(startIndex, endIndex);

        const returnPaginationInfo = document.getElementById("returnPaginationInfo");

        if (returnPaginationInfo) {
            returnPaginationInfo.textContent = totalItems === 0
                ? "Showing 0 of 0 results"
                : `Showing ${endIndex} of ${totalItems} results`;
        }

        if (countBadge) {
            const pendingCount = requests.filter(
                request => request.status === "Pending"
            ).length;
        
            countBadge.textContent = pendingCount > 0
                ? pendingCount
                : "";
        
            countBadge.classList.toggle("hidden", pendingCount === 0);
        }

        if (requests.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4" class="px-5 py-8 text-center text-gray-500">
                        No return pet requests found.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = currentRequests.map(request => {
            let petImage = request.pet_image || request.image_path || "";
        
            if (petImage && !petImage.startsWith("http") && !petImage.startsWith("/")) {
                petImage = `/uploads/pets/${petImage}`;
            }
        
            const statusBadge = getReturnRequestStatusBadgeHTML(request.status);
        
            const requestedDate = request.created_at
                ? new Date(request.created_at)
                : null;
        
            const appliedDate = requestedDate && !Number.isNaN(requestedDate.getTime())
                ? requestedDate.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                })
                : "N/A";
        
            const appliedTime = requestedDate && !Number.isNaN(requestedDate.getTime())
                ? requestedDate.toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true
                })
                : "";
        
            return `
                <tr class="hover:bg-gray-50/50 transition-colors">
                    <td class="py-4 px-6">
                        <div class="flex items-center gap-3">
                            ${
                                petImage
                                    ? `<img
                                        src="${escapeHtml(petImage)}"
                                        alt="${escapeHtml(request.pet_name || "Pet")}"
                                        class="w-9 h-9 rounded-full object-cover border border-gray-100"
                                        onerror="this.style.display='none';"
                                    />`
                                    : ""
                            }
                            <div>
                                <span class="font-semibold text-gray-900 block">
                                    ${escapeHtml(request.pet_name || request.animal_name || "N/A")}
                                </span>
                                <span class="text-xs text-gray-400 block mt-0.5">
                                    ${escapeHtml(request.pet_type || request.species || "Pet")}${request.pet_gender ? " · " + escapeHtml(request.pet_gender) : ""}
                                </span>
                            </div>
                        </div>
                    </td>
        
                    <td class="py-4 px-6">
                        <span class="font-medium text-gray-900 block">${appliedDate}</span>
                        <span class="text-xs text-gray-400 block mt-0.5">${appliedTime}</span>
                    </td>
        
                    <td class="py-4 px-6">
                        ${statusBadge}
                    </td>
        
                    <td class="py-4 px-6 text-center">
                        <div class="flex items-center justify-center gap-2 flex-wrap">
                        
                            <!-- View Details: Available for all statuses -->
                            <button type="button" onclick="viewReturnRequestDetails(${Number(request.return_request_id)})" class="text-blue-600 hover:text-blue-700 text-xs font-semibold border border-blue-200 rounded-lg px-3 py-2 hover:bg-blue-50 transition cursor-pointer">
                                <i class="fa-solid fa-eye mr-1"></i>
                                View Details
                            </button>

                            ${  request.status === "Approved" &&
                                request.adoption_status === "Adopted"
                                    ? `
                                        <button
                                            type="button"
                                            onclick="confirmPetReturnReceived(${Number(request.return_request_id)})"
                                            class="text-blue-600 hover:text-blue-700 text-xs font-semibold border border-blue-200 rounded-lg px-3 py-2 hover:bg-blue-50 transition cursor-pointer"
                                        >
                                            <i class="fa-solid fa-camera mr-1"></i>
                                            Confirm Pet Received
                                        </button>
                                    `
                                    : request.status === "Returned" &&
                                      request.adoption_status === "Adopted" &&
                                      Number(request.is_latest_return_request) === 1
                                        ? `
                                            <button
                                                type="button"
                                                onclick="markReturnedPetAsAvailable(${Number(request.return_request_id)})"
                                                class="text-emerald-600 hover:text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-lg px-3 py-2 hover:bg-emerald-50 transition cursor-pointer"
                                            >
                                                <i class="fa-solid fa-check-circle mr-1"></i>
                                                Mark as Available
                                            </button>
                                        `
                                        : request.status === "Returned" &&
                                        request.adoption_status === "Available"
                                            ? `
                                                <span class="text-xs text-emerald-600 font-semibold">
                                                    <i class="fa-solid fa-check-circle mr-1"></i>
                                                    Available
                                                </span>
                                            `
                                            : ""
                            }
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        const returnPaginationControls = document.getElementById(
            "returnPaginationControls"
        );
        
        if (returnPaginationControls) {
            let html = "";
        
            // Previous button
            html += `
                <button
                    type="button"
                    onclick="changeReturnPage(${returnCurrentPage - 1})"
                    ${returnCurrentPage === 1 ? "disabled" : ""}
                    class="w-8 h-8 flex items-center justify-center border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition"
                >
                    <i class="fa-solid fa-chevron-left"></i>
                </button>
            `;
        
            // Page numbers
            for (let page = 1; page <= totalPages; page++) {
                html += page === returnCurrentPage
                    ? `
                        <button
                            type="button"
                            disabled
                            class="w-8 h-8 flex items-center justify-center border border-blue-600 bg-blue-50 text-blue-600 font-semibold rounded-lg text-xs"
                        >
                            ${page}
                        </button>
                    `
                    : `
                        <button
                            type="button"
                            onclick="changeReturnPage(${page})"
                            class="w-8 h-8 flex items-center justify-center border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-lg text-xs font-medium transition"
                        >
                            ${page}
                        </button>
                    `;
            }
        
            // Next button
            html += `
                <button
                    type="button"
                    onclick="changeReturnPage(${returnCurrentPage + 1})"
                    ${returnCurrentPage === totalPages || totalPages === 0 ? "disabled" : ""}
                    class="w-8 h-8 flex items-center justify-center border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition"
                >
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            `;
        
            returnPaginationControls.innerHTML = html;
        }
    } catch (error) {
        console.error("Error loading return pet requests:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="4" class="px-5 py-8 text-center text-red-500">
                    Failed to load return pet requests. Please check the browser console.
                </td>
            </tr>
        `;
    }
}

async function confirmPetReturnReceived(requestId) {
    const result = await Swal.fire({
        title: "Confirm Pet Received",
        html: `
            <div class="text-left space-y-3">
                <p class="text-sm text-gray-600">
                    Confirm that your organization has physically received the returned pet.
                </p>

                <label for="organizationReceivedPhoto"
                    class="block text-sm font-semibold text-gray-700">
                    Upload Receipt Proof Photo
                    <span class="text-red-500">*</span>
                </label>

                <input
                    type="file"
                    id="organizationReceivedPhoto"
                    accept="image/jpeg,image/png,image/webp"
                    class="block w-full text-sm text-gray-600
                    file:mr-3 file:py-2 file:px-4
                    file:rounded-lg file:border-0
                    file:bg-blue-50 file:text-blue-700
                    hover:file:bg-blue-100"
                />

                <p class="text-xs text-gray-400">
                    Accepted formats: JPG, PNG, and WEBP.
                </p>
            </div>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Confirm Receipt",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#2563eb",

        preConfirm: () => {
            const fileInput = document.getElementById(
                "organizationReceivedPhoto"
            );

            const file = fileInput?.files?.[0];

            if (!file) {
                Swal.showValidationMessage(
                    "Please upload a photo confirming receipt of the pet."
                );
                return false;
            }

            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(file.type)) {
                Swal.showValidationMessage(
                    "Only JPG, PNG, and WEBP images are allowed."
                );
                return false;
            }

            if (file.size > 5 * 1024 * 1024) {
                Swal.showValidationMessage(
                    "The image must not exceed 5 MB."
                );
                return false;
            }

            return file;
        }
    });

    if (!result.isConfirmed || !result.value) return;

    try {
        // Get CSRF token
        const csrfResponse = await fetch("/auth/csrf-token", {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.token) {
            throw new Error(
                "Unable to get security token. Please refresh and try again."
            );
        }

        // Prepare photo upload
        const formData = new FormData();

        formData.append(
            "organizationReceivedPhoto",
            result.value
        );

        // Submit confirmation
        const response = await fetch(
            `/org/return-requests/${encodeURIComponent(requestId)}/confirm-received`,
            {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json",
                    "x-csrf-token": csrfData.token
                },
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Failed to confirm pet receipt."
            );
        }

        await Swal.fire({
            icon: "success",
            title: "Pet Receipt Confirmed!",
            text: data.message ||
                "The pet has been successfully marked as returned.",
            confirmButtonColor: "#2563eb"
        });

        // Refresh both tables
        await fetchReturnPetRequests();
        await fetchAdoptionApplications();

    } catch (error) {
        console.error("Confirm Pet Return Received Error:", error);

        Swal.fire({
            icon: "error",
            title: "Confirmation Failed",
            text: error.message || "Something went wrong.",
            confirmButtonColor: "#dc2626"
        });
    }
}

async function markReturnedPetAsAvailable(requestId) {
    const confirmed = await Swal.fire({
        title: "Mark Pet as Available?",
        text: "Have you confirmed that this returned pet is ready for adoption?",
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Yes, Mark as Available",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#16a34a"
    });

    if (!confirmed.isConfirmed) return;

    try {
        const response = await fetch(
            `/org/return-requests/${encodeURIComponent(requestId)}/mark-available`,
            {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Failed to mark the pet as available."
            );
        }

        await Swal.fire({
            icon: "success",
            title: "Pet Now Available!",
            text: data.message || "The returned pet is now available for adoption.",
            confirmButtonColor: "#2563eb"
        });

        await fetchReturnPetRequests();
        await fetchAdoptionApplications();

    } catch (error) {
        console.error("Mark Returned Pet Available Error:", error);

        Swal.fire({
            icon: "error",
            title: "Update Failed",
            text: error.message || "Something went wrong.",
            confirmButtonColor: "#dc2626"
        });
    }
}

async function changeReturnPage(newPage) {
    const totalPages = Math.ceil(
        returnPetRequests.length / returnItemsPerPage
    );

    if (newPage < 1 || newPage > totalPages) return;

    returnCurrentPage = newPage;
    await fetchReturnPetRequests();
}

function getReturnRequestStatusBadgeHTML(status) {
    const cleanStatus = String(status || "").toLowerCase().trim();

    if (cleanStatus === "approved") {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-600">Approved</span>`;
    }

    if (cleanStatus === "rejected") {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-rose-100 text-rose-500">Rejected</span>`;
    }

    if (cleanStatus === "declined by adopter") {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-600">Declined by Adopter</span>`;
    }

    if (cleanStatus === "returned") {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-600">Returned</span>`;
    }

    return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-600">Pending</span>`;
}

async function updateReturnRequestStatus(requestId, status) {
    const action = status === "Approved" ? "approve" : "reject";

    const confirmed = await Swal.fire({
        title: `${status} Return Request?`,
        text: `Are you sure you want to ${action} this pet return request?`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: `Yes, ${action}`,
        cancelButtonText: "Cancel",
        confirmButtonColor: status === "Approved" ? "#16a34a" : "#dc2626"
    });

    if (!confirmed.isConfirmed) return;

    try {
        // Get CSRF token
        const csrfResponse = await fetch("/auth/csrf-token", {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.token) {
            throw new Error(
                "Unable to get security token. Please refresh and try again."
            );
        }

        const response = await fetch(
            `/org/return-requests/${encodeURIComponent(requestId)}/status`,
            {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                    "x-csrf-token": csrfData.token
                },
                body: JSON.stringify({
                    status: status
                })
            }
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || `Failed to ${action} return request.`
            );
        }

        await Swal.fire({
            icon: "success",
            title: status === "Approved" ? "Return Approved" : "Return Rejected",
            text: data.message || (
                status === "Approved"
                    ? "The return request has been approved. The pet will remain unavailable until you confirm that it is ready for adoption and mark it as available."
                    : "The pet remains adopted."
            ),
            confirmButtonColor: "#2563eb"
        });

        await fetchReturnPetRequests();

        // Refresh the existing adoption applications table as well.
        await fetchAdoptionApplications();

    } catch (error) {
        console.error("Error updating return request:", error);

        await Swal.fire({
            icon: "error",
            title: "Action Failed",
            text: error.message || "Unable to update the return request.",
            confirmButtonColor: "#dc2626"
        });
    }
}

async function respondToDeclinedOrganizationReturnRequest(requestId, action) {
    const isProceed = action === "proceed";

    const result = await Swal.fire({
        title: isProceed
            ? "Proceed with Pet Return?"
            : "Cancel Return Request?",
        input: "textarea",
        inputLabel: "Organization's Response",
        inputPlaceholder: isProceed
            ? "Explain why the organization will proceed with the pet return..."
            : "Explain why the organization is cancelling the return request...",
        inputAttributes: {
            maxlength: 1000
        },
        inputValidator: (value) => {
            if (!value || !value.trim()) {
                return "Please provide your response.";
            }

            if (value.trim().length > 1000) {
                return "Your response must not exceed 1000 characters.";
            }
        },
        icon: "question",
        showCancelButton: true,
        confirmButtonText: isProceed
            ? "Proceed with Return"
            : "Cancel Return Request",
        cancelButtonText: "Go Back",
        confirmButtonColor: isProceed ? "#059669" : "#e11d48"
    });

    if (!result.isConfirmed) return;

    try {
        const csrfRes = await fetch("/auth/csrf-token");
        const csrfData = await csrfRes.json();

        if (!csrfRes.ok || !csrfData.csrfToken) {
            throw new Error("Unable to retrieve security token.");
        }

        const response = await fetch(
            `/org/return-requests/${requestId}/organization-decision`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "x-csrf-token": csrfData.csrfToken
                },
                body: JSON.stringify({
                    action,
                    organization_response: result.value.trim()
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Failed to process the organization decision.");
        }

        await Swal.fire({
            icon: "success",
            title: "Decision Saved",
            text: data.message
        });

        // // Refresh the return requests list.
        // if (typeof loadReturnPetRequests === "function") {
        //     await loadReturnPetRequests();
        // }

        // // Refresh the adoption application list if available.
        // if (typeof loadAdoptionApplications === "function") {
        //     await loadAdoptionApplications();
        // }

        // Refresh the return requests list.
        await fetchReturnPetRequests();

    } catch (error) {
        console.error("Organization Return Decision Error:", error);

        Swal.fire({
            icon: "error",
            title: "Unable to Process",
            text: error.message || "Something went wrong."
        });
    }
}

// =====================================================
// LOAD ORGANIZATION'S PREVIOUS PET RETURN REQUEST HISTORY
// =====================================================
async function loadOrgReturnRequestHistory(applicationId) {
    const container = document.getElementById("org-return-history-content");

    if (!container) return;

    container.innerHTML = `
        <p class="text-sm text-gray-400 italic">Loading previous requests...</p>
    `;

    const recordsPerPage = 5;

    try {
        const response = await fetch(
            `/org/return-requests/${encodeURIComponent(applicationId)}/history`
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Failed to load history.");
        }

        const history = Array.isArray(data.history) ? data.history : [];

        if (!history.length) {
            container.innerHTML = `
                <p class="text-sm text-gray-400 italic">
                    No previous return requests found.
                </p>
            `;
            return;
        }

        let currentPage = 1;

        function renderHistoryPage() {
            const totalPages = Math.ceil(history.length / recordsPerPage);
            const startIndex = (currentPage - 1) * recordsPerPage;

            const pageRecords = history.slice(
                startIndex,
                startIndex + recordsPerPage
            );

            container.innerHTML = pageRecords.map(item => {
                const submittedDate = item.created_at
                    ? new Date(item.created_at)
                    : null;

                const formattedDate =
                    submittedDate && !Number.isNaN(submittedDate.getTime())
                        ? submittedDate.toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "numeric",
                            minute: "2-digit"
                        })
                        : "N/A";

                const proofTypes = [
                    {
                        field: "adopter_return_photo",
                        type: "adopter",
                        label: "Adopter's Return Proof"
                    },
                    {
                        field: "org_reject_proof",
                        type: "rejection",
                        label: "Organization's Rejection Proof"
                    },
                    {
                        field: "organization_received_photo",
                        type: "organization",
                        label: "Organization's Receipt Proof"
                    }
                ];

                const proofsHTML = proofTypes
                    .filter(proof => item[proof.field])
                    .map(proof => `
                        <div class="mt-3">
                            <p class="text-xs font-semibold text-gray-500 mb-2">
                                ${proof.label}
                            </p>

                            <img
                                src="/org/return-request-history/${encodeURIComponent(item.history_id)}/proof/${proof.type}"
                                alt="${proof.label}"
                                class="w-full max-h-48 object-contain rounded-lg border border-gray-200 bg-white"
                            />
                        </div>
                    `)
                    .join("");

                return `
                    <div class="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
                        <div class="flex items-center justify-between gap-3">
                            <p class="text-sm font-bold text-gray-800">
                                Previous Request #${startIndex + pageRecords.indexOf(item) + 1}
                            </p>

                            ${getReturnRequestStatusBadgeHTML(item.status)}
                        </div>

                        <div>
                            <p class="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                                Previous Return Reason
                            </p>

                            <p class="text-sm text-gray-700 whitespace-pre-wrap break-words">
                                ${escapeHtml(item.return_reason || "No reason provided.")}
                            </p>
                        </div>

                        <div>
                            <p class="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                                Organization's Previous Response
                            </p>

                            <p class="text-sm text-gray-700 whitespace-pre-wrap break-words">
                                ${escapeHtml(item.organization_response || "No response recorded.")}
                            </p>
                        </div>

                        ${proofsHTML || `
                            <p class="text-xs text-gray-400 italic">
                                No previous proof photos available.
                            </p>
                        `}

                        <p class="text-xs text-gray-400">
                            Submitted on ${formattedDate}
                        </p>
                    </div>
                `;
            }).join("");

            // Pagination controls
            if (totalPages > 1) {
                const pagination = document.createElement("div");
                pagination.className = "flex items-center justify-between gap-3 pt-4 mt-4 border-t border-gray-200";

                const pageInfo = document.createElement("p");
                pageInfo.className = "text-xs text-gray-500";
                pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;

                const buttons = document.createElement("div");
                buttons.className = "flex items-center gap-2";

                const previousButton = document.createElement("button");
                previousButton.type = "button";
                previousButton.textContent = "Previous";
                previousButton.disabled = currentPage === 1;
                previousButton.className = "px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed";

                previousButton.addEventListener("click", () => {
                    if (currentPage > 1) {
                        currentPage--;
                        renderHistoryPage();
                    }
                });

                const nextButton = document.createElement("button");
                nextButton.type = "button";
                nextButton.textContent = "Next";
                nextButton.disabled = currentPage === totalPages;
                nextButton.className = "px-3 py-2 text-xs font-semibold rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed";

                nextButton.addEventListener("click", () => {
                    if (currentPage < totalPages) {
                        currentPage++;
                        renderHistoryPage();
                    }
                });

                buttons.append(previousButton, nextButton);
                pagination.append(pageInfo, buttons);
                container.appendChild(pagination);
            }
        }

        renderHistoryPage();

    } catch (error) {
        console.error("Load Organization Return History Error:", error);

        container.innerHTML = `
            <p class="text-sm text-rose-500">
                Unable to load previous return request history.
            </p>
        `;
    }
}

function viewReturnRequestDetails(requestId) {
    const request = returnPetRequests.find(
        item => Number(item.return_request_id) === Number(requestId)
    );

    if (!request) {
        Swal.fire({
            icon: "error",
            title: "Request Not Found",
            text: "Unable to load the return request details."
        });
        return;
    }

    const requestedDate = request.created_at
        ? new Date(request.created_at)
        : null;

    const formattedDate =
        requestedDate && !Number.isNaN(requestedDate.getTime())
            ? requestedDate.toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit"
            })
            : "N/A";
    
        const petName = escapeHtml(request.pet_name || request.animal_name || "N/A");
        
        let petImage = request.pet_image || request.image_path || "";

        if (petImage && !petImage.startsWith("http") && !petImage.startsWith("/")) {
            petImage = `/uploads/pets/${petImage}`;
        }

        const reason = request.return_reason?.trim();

        const adopterResponseHTML = request.status === "Declined by Adopter"
            ? `
                <div class="rounded-xl border border-orange-200 bg-orange-50/50 p-4">
                    <p class="text-xs font-semibold uppercase tracking-wide text-orange-700 mb-2">
                        Adopter's Explanation
                    </p>
                    <p class="text-sm text-gray-700 whitespace-pre-wrap break-words">
                        ${escapeHtml(request.adopter_response || "No explanation provided.")}
                    </p>
                </div>
            `
            : "";

        const adopterProofUrl = `/org/return-requests/${request.return_request_id}/proof/adopter`;

        const organizationProofUrl = `/org/return-requests/${request.return_request_id}/proof/organization`;

        const organizationSupportingProofUrl = `/org/return-requests/${request.return_request_id}/proof/organization_supporting`;

        const rejectionProofUrl = `/org/return-requests/${request.return_request_id}/proof/rejection`;

        const rejectionReasonHTML = request.status === "Rejected"
            ? `
                <div class="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                    <div>
                        <p class="text-xs font-semibold uppercase tracking-wide text-rose-700 mb-2">
                            Organization's Rejection Reason
                        </p>
                        <p class="text-sm text-gray-700 whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(request.organization_response || "No rejection reason available.")}</p>
                    </div>

                    <div>
                        <p class="text-xs font-semibold uppercase tracking-wide text-rose-700 mb-2">
                            Organization's Rejection Proof
                        </p>

                        ${
                            request.org_reject_proof
                                ? `<img
                                    src="${rejectionProofUrl}"
                                    alt="Organization rejection proof"
                                    class="w-full max-h-64 object-contain rounded-xl border border-gray-200 bg-white"
                                />`
                                : `<p class="text-xs text-gray-400 italic">Rejection proof not available.</p>`
                        }
                    </div>
                </div>
            `
            : "";

        const adopterProofHTML = request.adopter_return_photo
            ? `
                <div>
                    <p class="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                        Adopter's Return Proof
                    </p>
                    <img
                        src="${adopterProofUrl}"
                        alt="Adopter return proof"
                        class="w-full max-h-64 object-contain rounded-xl border border-gray-200 bg-gray-50"
                    />
                </div>
            `
            : `<p class="text-xs text-gray-400 italic">Adopter proof photo not available.</p>`;

        const organizationProofHTML = request.organization_received_photo
            ? `
                <div>
                    <p class="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                        Organization's Receipt Proof
                    </p>
                    <img
                        src="${organizationProofUrl}"
                        alt="Organization receipt proof"
                        class="w-full max-h-64 object-contain rounded-xl border border-gray-200 bg-gray-50"
                    />
                </div>
            `
            : `<p class="text-xs text-gray-400 italic">Organization receipt photo has not been uploaded yet.</p>`;
        
        const organizationSupportingProofHTML =
        request.request_initiator === "Organization" &&
        request.organization_supporting_proof
            ? `
                <div>
                    <p class="text-xs font-semibold uppercase tracking-wide text-orange-600 mb-2">
                        Organization's Supporting Proof
                    </p>
                    <img
                        src="${organizationSupportingProofUrl}"
                        alt="Organization supporting proof"
                        class="w-full max-h-64 object-contain rounded-xl border border-orange-200 bg-gray-50"
                    />
                </div>
            `
            : "";

        // NOTE: no whitespace inside <p> tags that use whitespace-pre-wrap
        const reasonHTML = reason
            ? `<p class="text-sm text-gray-700 whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(reason)}</p>`
            : `<p class="text-sm text-gray-400 italic">No reason provided</p>`;
        
            const isOrganizationDeclinedRequest =
            request.request_initiator === "Organization" &&
            request.status === "Declined by Adopter";

        const organizationDecisionButtonsHTML = isOrganizationDeclinedRequest
            ? `
                <div class="flex flex-col gap-3 pt-2">
                    <button
                        type="button"
                        onclick="Swal.close(); respondToDeclinedOrganizationReturnRequest(${Number(request.return_request_id)}, 'proceed')"
                        class="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-2.5 transition"
                    >
                        <i class="fa-solid fa-check mr-1"></i>
                        Proceed with Pet Return
                    </button>

                    <button
                        type="button"
                        onclick="Swal.close(); respondToDeclinedOrganizationReturnRequest(${Number(request.return_request_id)}, 'cancel')"
                        class="w-full rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold py-2.5 transition"
                    >
                        <i class="fa-solid fa-xmark mr-1"></i>
                        Cancel Return Request
                    </button>
                </div>
            `
            : "";

        const decisionButtonsHTML = request.status === "Pending"
            ? `
                <div class="flex gap-3 pt-2">
                    <button
                        type="button"
                        onclick="Swal.close(); updateReturnRequestStatus(${Number(request.return_request_id)}, 'Approved')"
                        class="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-2.5 transition"
                    >
                        <i class="fa-solid fa-check mr-1"></i>
                        Approve
                    </button>

                    <button
                        type="button"
                        onclick="Swal.close(); showRejectReturnRequestForm(${Number(request.return_request_id)})"
                        class="flex-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold py-2.5 transition"
                    >
                        <i class="fa-solid fa-xmark mr-1"></i>
                        Reject
                    </button>
                </div>
            `
        : "";

        Swal.fire({
            width: 480,
            showCloseButton: true,
            showConfirmButton: false,
            confirmButtonColor: "#2563eb",
            footer: isOrganizationDeclinedRequest
                    ? organizationDecisionButtonsHTML
                    : decisionButtonsHTML,
            customClass: {
                popup: "rounded-2xl",
                htmlContainer: "!m-0 !p-0 !text-left",
                actions: "!mt-4",
                confirmButton: "!rounded-lg !px-6 !py-2 !text-sm !font-semibold",
                 footer: "!m-0 !px-6 !py-4 !border-t !border-gray-100 !bg-white"
            },

            didOpen: (popup) => {
                popup.style.maxHeight = "85vh";
                popup.style.overflow = "hidden";

                const content = popup.querySelector(".swal2-html-container");

                content.style.maxHeight = "65vh";
                content.style.overflowY = "auto";
                content.style.overscrollBehavior = "contain";

                const footer = popup.querySelector(".swal2-footer");

                if (footer) {
                    footer.style.position = "sticky";
                    footer.style.bottom = "0";
                    footer.style.zIndex = "10";
                }
            },
            title: "",
            html: `
                <div style="text-align:left">
                    <!-- Header -->
                    <div class="px-6 pt-6 pb-4 border-b border-gray-100">
                        <p class="text-xs font-bold uppercase tracking-wide text-gray-400 mb-4">
                            Return Request
                        </p>

                        <div class="flex items-center justify-between gap-4">
                            <div class="flex items-center gap-3 min-w-0">
                                ${
                                    petImage
                                        ? `<img
                                            src="${escapeHtml(petImage)}"
                                            alt="${petName}"
                                            class="h-12 w-12 shrink-0 rounded-full object-cover border border-gray-200"
                                            onerror="this.style.display='none';"
                                        />`
                                        : `<div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                                            <i class="fa-solid fa-paw"></i>
                                        </div>`
                                }

                                <h3 class="text-lg font-bold text-gray-900 truncate">
                                    ${petName}
                                </h3>
                            </div>

                            <div class="shrink-0">
                                ${getReturnRequestStatusBadgeHTML(request.status)}
                            </div>
                        </div>
                    </div>

                    <!-- Body -->
                    <div class="px-6 py-5 space-y-5">
                        <div>
                            <p class="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Return Reason</p>
                            <div class="rounded-xl bg-gray-50 border border-gray-100 p-3.5">${reasonHTML}</div>
                        </div>

                        ${adopterResponseHTML}

                        ${adopterProofHTML}

                        ${organizationProofHTML}

                        ${organizationSupportingProofHTML}

                        ${rejectionReasonHTML}
    
                        <div class="flex items-center gap-2 text-xs text-gray-500">
                            <i class="fa-regular fa-calendar"></i>
                            <span>Requested on <span class="font-medium text-gray-700">${formattedDate}</span></span>
                        </div>
                    </div>

                    <!-- PREVIOUS RETURN REQUEST HISTORY -->
                    <div class="pt-4 border-t border-gray-200">
                        <div class="mb-3">
                            <p class="text-sm font-bold text-gray-800">
                                <i class="fa-solid fa-clock-rotate-left text-orange-500 mr-1"></i>
                                Previous Return Request History
                            </p>

                            <p class="text-xs text-gray-500 mt-1">
                                View the adopter's previous return requests and your organization's past responses.
                            </p>
                        </div>

                        <div id="org-return-history-content" class="space-y-3">
                            <p class="text-sm text-gray-400 italic">
                                Loading previous requests...
                            </p>
                        </div>
                    </div>
                </div>
            `
        });

        // LOAD PREVIOUS RETURN REQUEST HISTORY
        loadOrgReturnRequestHistory(request.application_id);
}

function showRejectReturnRequestForm(requestId) {
    Swal.fire({
        title: "Reject Return Request",
        html: `
            <div class="text-left space-y-4">
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Rejection Reason <span class="text-red-500">*</span>
                    </label>

                    <textarea
                        id="returnRejectionReason"
                        rows="4"
                        maxlength="1000"
                        placeholder="Explain why this return request is being rejected..."
                        class="w-full rounded-lg border border-gray-300 p-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none resize-none"
                    ></textarea>

                    <p class="text-xs text-gray-400 mt-1">
                        Maximum of 1000 characters.
                    </p>
                </div>

                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Supporting Proof Photo <span class="text-red-500">*</span>
                    </label>

                    <input
                        type="file"
                        id="returnRejectionProof"
                        accept="image/jpeg,image/png,image/webp"
                        class="block w-full text-sm text-gray-600
                        file:mr-3 file:rounded-lg file:border-0
                        file:bg-blue-50 file:px-4 file:py-2
                        file:text-sm file:font-semibold file:text-blue-700
                        hover:file:bg-blue-100"
                    />

                    <p class="text-xs text-gray-400 mt-1">
                        Accepted formats: JPG, PNG, WEBP. Maximum size: 5 MB.
                    </p>
                </div>
            </div>
        `,
        width: 480,
        showCancelButton: true,
        confirmButtonText: "Submit Rejection",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#dc2626",
        focusConfirm: false,

        preConfirm: () => {
            const reason = document
                .getElementById("returnRejectionReason")
                .value.trim();

            const proofInput = document.getElementById("returnRejectionProof");
            const proof = proofInput.files[0];

            if (!reason) {
                Swal.showValidationMessage("Please provide a rejection reason.");
                return false;
            }

            if (!proof) {
                Swal.showValidationMessage("Please upload a supporting proof photo.");
                return false;
            }

            if (reason.length > 1000) {
                Swal.showValidationMessage("Rejection reason must not exceed 1000 characters.");
                return false;
            }

            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(proof.type)) {
                Swal.showValidationMessage("Only JPG, PNG, and WEBP images are allowed.");
                return false;
            }

            if (proof.size > 5 * 1024 * 1024) {
                Swal.showValidationMessage("Proof image must not exceed 5 MB.");
                return false;
            }

            return {
                reason,
                proof
            };
        }
    }).then(async (result) => {
        if (!result.isConfirmed) return;

        await submitReturnRequestRejection(
            requestId,
            result.value.reason,
            result.value.proof
        );
    });
}

async function submitReturnRequestRejection(requestId, reason, proof) {
    const formData = new FormData();

    formData.append("status", "Rejected");
    formData.append("organization_response", reason);
    formData.append("orgRejectProof", proof);

    try {
        Swal.fire({
            title: "Submitting Rejection...",
            text: "Please wait while we process your request.",
            allowOutsideClick: false,
            allowEscapeKey: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });

        const csrfResponse = await fetch("/auth/csrf-token", {
            credentials: "same-origin"
        });

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.token) {
            throw new Error("Unable to verify CSRF token. Please refresh the page.");
        }

        const response = await fetch(
            `/org/return-requests/${encodeURIComponent(requestId)}/status`,
            {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    "X-CSRF-Token": csrfData.token
                },
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Failed to reject the return request."
            );
        }

        await Swal.fire({
            icon: "success",
            title: "Return Rejected",
            text: data.message || "The return request has been rejected successfully.",
            confirmButtonColor: "#2563eb"
        });

        await fetchReturnPetRequests();

        // Refresh the existing adoption applications table.
        await fetchAdoptionApplications();

    } catch (error) {
        console.error("Error rejecting return request:", error);

        await Swal.fire({
            icon: "error",
            title: "Rejection Failed",
            text: error.message || "Unable to reject the return request.",
            confirmButtonColor: "#dc2626"
        });
    }
}

// Helper: Update Stat Cards
function updateStatCards(data) {
    let active = 0;     // Under Review
    let approved = 0;   // Approved
    let declined = 0;   // Declined / Rejected
    let interview = 0;  // Interview Scheduled

    data.forEach(app => {
        // I-normalize ang status string para hindi magka-error sa casing o scores
        const status = (app.status || '').toLowerCase().replace(/_/g, ' ').trim();

        if (status.includes('approved')) {
            approved++;
        } else if (status.includes('declined') || status.includes('rejected')) {
            declined++;
        } else if (status.includes('interview') || status.includes('scheduled')) {
            interview++;
        } else if (status.includes('review') || status.includes('pending') || status === '') {
        // Tanging 'Under Review' at 'Pending' lamang ang bibilangin dito (hindi kasama ang 'Cancelled')
            active++;
        }
    });

    // I-update ang mga numero sa UI
    document.getElementById("statActiveApps").textContent = active;
    document.getElementById("statSuccessfulApps").textContent = approved;
    document.getElementById("statDeclinedApps").textContent = declined;
    document.getElementById("statInterviewApps").textContent = interview;
}

// Helper: Filter Function
function filterAndRenderTable() {
    const searchVal = (document.getElementById("searchInput")?.value || "").toLowerCase().trim();
    const statusVal = (document.getElementById("statusFilter")?.value || "ALL").toLowerCase();
    const cancelledByVal = (document.getElementById("cancelledByFilter")?.value || "ALL").toLowerCase();
    
    filteredApplications = allApplications.filter(app => {
        // 1. Search Filter (Applicant Name, Email, o Pet Name)
        const matchesSearch = 
            (app.applicant_name || '').toLowerCase().includes(searchVal) ||
            (app.applicant_email || '').toLowerCase().includes(searchVal) ||
            (app.pet_name || '').toLowerCase().includes(searchVal);

        
        let rawStatus = (app.status || '').toLowerCase().replace(/_/g, ' ').trim();
        const isPostInterview = rawStatus.includes('post-interview') || rawStatus.includes('post interview');
        
        if (!isPostInterview && (!rawStatus || rawStatus.includes('pending') || rawStatus.includes('review'))) {
            rawStatus = 'under review';
        }

        // 3. Status Matching Check
        let matchesStatus = false;

        if (statusVal === "all") {
            matchesStatus = true;
        } else if (statusVal === "under_review" && rawStatus.includes("review")) {
            matchesStatus = true;
        } else if (statusVal === "interview_scheduled" && (rawStatus.includes("interview") || rawStatus.includes("scheduled"))) {
             matchesStatus = true;
        } else if (statusVal === "post_interview_review" && isPostInterview) {
            matchesStatus = true;
        } else if (statusVal === "approved" && rawStatus.includes("approved")) {
             matchesStatus = true;
        } else if (statusVal === "returned" && rawStatus.includes("returned")) {
            matchesStatus = true;
        } else if (statusVal === "declined" && (rawStatus.includes("declined") || rawStatus.includes("rejected"))) {
            matchesStatus = true;
        } else if (statusVal === "cancelled" && rawStatus.includes("cancelled")) {
            if (cancelledByVal === "all") {
                matchesStatus = true;
            } else if (cancelledByVal === "cancelled_by_adopter") {
                matchesStatus = rawStatus.includes("cancelled by adopter");
            } else if (cancelledByVal === "cancelled_by_organization") {
                matchesStatus = rawStatus.includes("cancelled by organization");
            }
        }

        return matchesSearch && matchesStatus;
    });

    currentPage = 1; // Panatilihing nasa page 1 pagkatapos mag-filter
    renderTableRows();
}

// Helper: Render Dynamic HTML Rows with Pagination
function renderTableRows() {
    const tableBody = document.getElementById("applicationsTableBody");
    const paginationInfo = document.getElementById("paginationInfo");
    const paginationControls = document.getElementById("paginationControls");

    const totalItems = filteredApplications.length;

    if (totalItems === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" class="py-8 text-center text-gray-400">
                    No adoption applications found.
                </td>
            </tr>
        `;
        paginationInfo.textContent = "Showing 0 of 0 results";
        paginationControls.innerHTML = "";
        return;
    }

    // Calculate Pagination Slices
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
    const currentData = filteredApplications.slice(startIndex, endIndex);

    const fallbackImg = "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=80&h=80";

    tableBody.innerHTML = currentData.map(app => {
        const statusBadge = getStatusBadgeHTML(app.status);
        
        let petImage = app.pet_image;
        if (!petImage) {
            petImage = fallbackImg;
        } else if (!petImage.startsWith("http") && !petImage.startsWith("/")) {
            petImage = `/uploads/pets/${petImage}`; 
        }

        return `
            <tr class="hover:bg-gray-50/50 transition-colors">
                <td class="py-4 px-6">
                    <span class="font-semibold text-gray-900 block">${escapeHtml(app.applicant_name || 'N/A')}</span>
                    <span class="text-xs text-gray-400 block mt-0.5">${escapeHtml(app.applicant_email || '')}</span>
                </td>
                <td class="py-4 px-6">
                    <div class="flex items-center gap-3">
                        <img src="${petImage}" 
                                alt="${escapeHtml(app.pet_name || 'Pet')}" 
                                onerror="this.onerror=null; this.src='${fallbackImg}';"
                                class="w-9 h-9 rounded-full object-cover border border-gray-100" />
                        <div>
                            <span class="font-semibold text-gray-900 block">${escapeHtml(app.pet_name || 'N/A')}</span>
                            <span class="text-xs text-gray-400 block mt-0.5">${escapeHtml(app.pet_type || "Pet")}${app.pet_gender ? ' · ' + escapeHtml(app.pet_gender) : ''}</span>
                        </div>
                    </div>
                </td>
                <td class="py-4 px-6">
                    ${statusBadge}
                </td>
                <td class="py-4 px-6">
                    <span class="font-medium text-gray-900 block">${app.applied_date || 'N/A'}</span>
                    <span class="text-xs text-gray-400 block mt-0.5">${app.applied_time || ""}</span>
                </td>
                <td class="py-4 px-6 text-center">
                    <button onclick="viewApplicationDetails('${app.id}')" class="text-gray-400 hover:text-blue-600 transition-colors p-2 rounded-lg hover:bg-gray-100 cursor-pointer" title="View Application">
                        <i class="fa-regular fa-eye text-lg"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    // Update Info Text
    paginationInfo.textContent = `Showing ${endIndex} of ${totalItems} results`;

    // Render Pagination Buttons (Tulad ng nasa image)
    renderPaginationButtons(totalPages);
}

// Helper: Render Pagination UI Buttons (Matching UI design)
function renderPaginationButtons(totalPages) {
    const paginationControls = document.getElementById("paginationControls");
    let html = '';

    // Previous Button (<)
    const prevDisabled = currentPage === 1;
    html += `
        <button onclick="changePage(${currentPage - 1})" ${prevDisabled ? 'disabled' : ''} 
            class="w-8 h-8 flex items-center justify-center border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition">
            <i class="fa-solid fa-chevron-left"></i>
        </button>
    `;

    // Page Number Buttons
    for (let page = 1; page <= totalPages; page++) {
        if (page === currentPage) {
            html += `
                <button class="w-8 h-8 flex items-center justify-center border border-blue-600 bg-blue-50 text-blue-600 font-semibold rounded-lg text-xs">
                    ${page}
                </button>
            `;
        } else {
            html += `
                <button onclick="changePage(${page})" 
                    class="w-8 h-8 flex items-center justify-center border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-lg text-xs font-medium transition">
                    ${page}
                </button>
            `;
        }
    }

    // Next Button (>)
    const nextDisabled = currentPage === totalPages;
    html += `
        <button onclick="changePage(${currentPage + 1})" ${nextDisabled ? 'disabled' : ''} 
            class="w-8 h-8 flex items-center justify-center border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition">
            <i class="fa-solid fa-chevron-right"></i>
        </button>
    `;

    paginationControls.innerHTML = html;
}

// Change Page Action
function changePage(newPage) {
    currentPage = newPage;
    renderTableRows();
}

// Status Badge Component Helper
function getStatusBadgeHTML(status) {
    if (!status) status = '';
    
    // Gawing lowercase at palitan ang underscores para ligtas ang comparison
    const cleanStatus = status.toLowerCase().replace('_', ' ').trim();

    if (cleanStatus === 'post-interview review') {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-700">Post-Interview Review</span>`;
    }
    else if (cleanStatus.includes('approved')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-600">Approved</span>`;
    } 
    else if (cleanStatus.includes('declined') || cleanStatus.includes('rejected')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-rose-100 text-rose-500">Declined</span>`;
    } 
    else if (cleanStatus.includes('interview') || cleanStatus.includes('scheduled')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-600">Interview Scheduled</span>`;
    } 
    else if (cleanStatus.includes('review') || cleanStatus.includes('pending') || cleanStatus === '') {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-600">Under Review</span>`;
    } 
    else if (cleanStatus.includes('returned')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-600">Returned</span>`;
    }
    else if (cleanStatus.includes('cancelled by organization')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">Cancelled by Organization</span>`;
    }
    else if (cleanStatus.includes('cancelled by adopter')) {
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">Cancelled by Adopter</span>`;
    } 
    else {
        // Fallback lang para sa hindi kilalang status
        return `<span class="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">${status}</span>`;
    }
}

// Action Handler
function viewApplicationDetails(applicationId) {
    // 1. I-save ang ID sa browser memory (tago sa URL)
    sessionStorage.setItem("selectedApplicationId", applicationId);
    
    // 2. I-redirect sa page nang WALANG ?id= parameter
    window.location.href = "/org/adoption-details";
}

// Utility to prevent XSS
function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, function(m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
}

// ==========================================================
// INTERVIEW CALENDAR
// ==========================================================
// Default weekly availability, since there's no stored org schedule yet.
// Change this if your org's actual hours differ (0 = Sunday ... 6 = Saturday).
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Fallback lang ito habang naglo-load pa o kung walang laman ang response
let ORG_AVAILABILITY_BY_DAY = DAY_NAMES.map((_, i) => ({
    day_of_week: i,
    is_open: i !== 0,
    start_time: "08:00:00",
    end_time: "18:00:00"
}));

async function fetchOrgAvailability() {
    try {
        const res = await fetch('/api/organization/availability', { credentials: 'include' });
        const data = await res.json();
        if (data.success && Array.isArray(data.availability) && data.availability.length === 7) {
            ORG_AVAILABILITY_BY_DAY = data.availability;
        }
    } catch (err) {
        console.error("Failed to load org availability:", err);
    }
    updateAvailabilityHint();
}

function getAvailabilityForDay(dow) {
    return ORG_AVAILABILITY_BY_DAY.find(d => d.day_of_week === dow) || ORG_AVAILABILITY_BY_DAY[dow];
}

function updateAvailabilityHint() {
    const hintEl = document.getElementById("calendarAvailabilityHint");
    if (!hintEl) return;

    const openDays = ORG_AVAILABILITY_BY_DAY.filter(d => d.is_open);
    if (openDays.length === 0) {
        hintEl.textContent = "No availability set. Click \"Edit Time\" to configure your schedule.";
        return;
    }

    const openDayNames = openDays.map(d => DAY_NAMES[d.day_of_week].slice(0, 3)).join(", ");
    hintEl.textContent = `Open: ${openDayNames}. Click "Edit Time" to change your hours.`;
}

let calendarViewDate = new Date();
calendarViewDate.setDate(1);
let calendarSelectedDateStr = null;

async function openCalendarModal() {
    document.getElementById("calendarModal").classList.remove("hidden");
    calendarViewDate = new Date();
    calendarViewDate.setDate(1);

    await fetchOrgAvailability();

    // Kunin ang kasalukuyang petsa ngayon (bugal/araw ngayon)
    const now = new Date();
    const todayStr = formatDateStr(now.getFullYear(), now.getMonth(), now.getDate());

    calendarSelectedDateStr = todayStr;
    renderCalendarGrid();
    // Awtomatikong i-load at ipakita ang schedule ng araw na ito sa kanang panel
    selectCalendarDate(todayStr);
}

// ================= EDIT AVAILABILITY MODAL =================
function openEditAvailabilityModal() {
    const body = document.getElementById("availabilityFormBody");
    body.innerHTML = DAY_NAMES.map((name, dow) => {
        const day = getAvailabilityForDay(dow);
        const startVal = (day.start_time || "08:00:00").slice(0, 5);
        const endVal = (day.end_time || "18:00:00").slice(0, 5);
        return `
            <div class="availability-day-row flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50/50" data-day="${dow}">
                <label class="flex items-center gap-2 w-28 shrink-0 cursor-pointer">
                    <input type="checkbox" class="day-open-toggle w-4 h-4 accent-blue-600 cursor-pointer" data-day="${dow}" ${day.is_open ? 'checked' : ''} onchange="toggleDayRow(${dow})">
                    <span class="text-sm font-semibold text-gray-700">${name.slice(0, 3)}</span>
                </label>
                <input type="time" class="day-start-input flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm" data-day="${dow}" value="${startVal}" ${day.is_open ? '' : 'disabled'}>
                <span class="text-gray-400 text-sm">to</span>
                <input type="time" class="day-end-input flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm" data-day="${dow}" value="${endVal}" ${day.is_open ? '' : 'disabled'}>
            </div>
        `;
    }).join('');

    document.getElementById("editAvailabilityModal").classList.remove("hidden");
}

function closeEditAvailabilityModal() {
    document.getElementById("editAvailabilityModal").classList.add("hidden");
}

function toggleDayRow(dow) {
    const row = document.querySelector(`#availabilityFormBody .availability-day-row[data-day="${dow}"]`);
    if (!row) return;
    const isOpen = row.querySelector('.day-open-toggle').checked;
    row.querySelector('.day-start-input').disabled = !isOpen;
    row.querySelector('.day-end-input').disabled = !isOpen;
}

async function saveAvailability() {
    const rows = document.querySelectorAll('#availabilityFormBody .availability-day-row');
    const days = [];

    for (const row of rows) {
        const dow = parseInt(row.dataset.day, 10);
        const isOpen = row.querySelector('.day-open-toggle').checked;
        const startTime = row.querySelector('.day-start-input').value;
        const endTime = row.querySelector('.day-end-input').value;

        if (isOpen && (!startTime || !endTime || startTime >= endTime)) {
            alert(`${DAY_NAMES[dow]}: Start time must be earlier than end time.`);
            return;
        }

        days.push({
            day_of_week: dow,
            is_open: isOpen,
            start_time: startTime ? `${startTime}:00` : "08:00:00",
            end_time: endTime ? `${endTime}:00` : "18:00:00"
        });
    }

    const saveBtn = document.getElementById("saveAvailabilityBtn");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    try {
        const res = await fetch('/api/organization/availability', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ days })
        });
        const data = await res.json();

        if (data.success) {
            ORG_AVAILABILITY_BY_DAY = days;
            closeEditAvailabilityModal();
            updateAvailabilityHint();
            renderCalendarGrid();
            if (calendarSelectedDateStr) selectCalendarDate(calendarSelectedDateStr);
        } else {
            alert(data.message || "Failed to save availability.");
        }
    } catch (err) {
        console.error(err);
        alert("Something went wrong while saving.");
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Changes";
    }
}

function closeCalendarModal() {
    document.getElementById("calendarModal").classList.add("hidden");
}

function changeCalendarMonth(delta) {
    if (delta < 0) {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        const targetDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + delta, 1);

        // Huwag payagang lumipat kung ang target na buwan ay mas maaga kaysa sa kasalukuyang buwan ngayon
        if (targetDate.getFullYear() < currentYear || (targetDate.getFullYear() === currentYear && targetDate.getMonth() < currentMonth)) {
            return;
        }
    }
    calendarViewDate.setMonth(calendarViewDate.getMonth() + delta);
    renderCalendarGrid();
}

function getScheduledInterviews() {
    // Only count applications that are STILL actively "Interview Scheduled" right now.
    // If the org changes status to Under Review, Declined, Cancelled, or Approved,
    // that slot should stop being treated as booked on the calendar.
    return allApplications.filter(app => {
        if (!app.interview_date || !app.interview_time) return false;
        const cleanStatus = (app.status || '').toLowerCase().replace('_', ' ').trim();
        return cleanStatus.includes('interview') || cleanStatus.includes('scheduled');
    });
}

function getInterviewsByDate() {
    const map = {};
    getScheduledInterviews().forEach(app => {
        const dateStr = String(app.interview_date).split("T")[0];
        if (!map[dateStr]) map[dateStr] = [];
        map[dateStr].push(app);
    });
    return map;
}

function formatDateStr(year, month, day) {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getSlotsForDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const dayConfig = getAvailabilityForDay(dow);

    if (!dayConfig || !dayConfig.is_open) return [];

    const [startH, startM] = (dayConfig.start_time || "08:00:00").split(':').map(Number);
    const [endH, endM] = (dayConfig.end_time || "21:00:00").split(':').map(Number);

    const startTotalMin = startH * 60 + startM;
    const endTotalMin = endH * 60 + endM;

    const slots = [];
    for (let totalMin = startTotalMin; totalMin <= endTotalMin; totalMin += 1) {
        const hStr = String(Math.floor(totalMin / 60)).padStart(2, '0');
        const mStr = String(totalMin % 60).padStart(2, '0');
        slots.push(`${hStr}:${mStr}`);
    }
    return slots;
}

function renderCalendarGrid() {
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth();

    document.getElementById("calendarMonthLabel").textContent =
        calendarViewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        // Awtomatikong hanapin ang "Previous Month" button (ang unang button sa loob ng month navigation bar)
        const monthNavContainer = document.getElementById("calendarMonthLabel")?.parentElement;
        if (monthNavContainer) {
            const prevBtn = monthNavContainer.querySelector("button"); // Ang unang button ay ang < (left arrow)
            if (prevBtn) {
                if (year === currentYear && month <= currentMonth) {
                    prevBtn.disabled = true;
                    prevBtn.classList.add("opacity-40", "cursor-not-allowed", "bg-gray-50");
                    prevBtn.classList.remove("hover:bg-gray-50", "cursor-pointer");
                } else {
                    prevBtn.disabled = false;
                    prevBtn.classList.remove("opacity-40", "cursor-not-allowed", "bg-gray-50");
                    prevBtn.classList.add("hover:bg-gray-50", "cursor-pointer");
                }
            }
        }

    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const interviewsByDate = getInterviewsByDate();

    const todayStr = formatDateStr(now.getFullYear(), now.getMonth(), now.getDate());

    let cells = '';
    for (let i = 0; i < firstDayOfWeek; i++) {
        cells += `<div></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = formatDateStr(year, month, day);
        const bookedCount = (interviewsByDate[dateStr] || []).length;
        const totalSlots = getSlotsForDate(dateStr).length;
        const isPast = dateStr < todayStr;
        const isClosed = totalSlots === 0;

        // Mas malinaw na kulay: Indigo/Blue para sa may interview, Bright Teal para sa fully open
        let dotColor = 'bg-slate-300';
        if (!isPast) {
            if (bookedCount > 0) {
                dotColor = 'bg-indigo-600'; // Kulay Indigo (Malayo sa green)
            } else if (!isClosed) {
                dotColor = 'bg-teal-500';  // Kulay Teal / Turkesa
            }
        }

        const isSelected = dateStr === calendarSelectedDateStr;

        // Kung past date na, huwag nang payagang ma-click (alisin ang onclick o i-disable)
        if (isPast) {
            cells += `
                <div class="aspect-square rounded-lg text-sm flex flex-col items-center justify-center gap-1 text-gray-300 bg-gray-50 cursor-not-allowed">
                    <span>${day}</span>
                </div>
            `;
        } else {
        cells += `
            <button onclick="selectCalendarDate('${dateStr}')"
                class="aspect-square rounded-lg text-sm flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer
                    ${isSelected ? 'bg-blue-600 text-white font-bold' : 'hover:bg-gray-100 text-gray-700'}
                    ${isPast && !isSelected ? 'text-gray-300' : ''}">
                <span>${day}</span>
                ${!isSelected ? `<span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span>` : ''}
            </button>
        `;
        }
    }

    document.getElementById("calendarGrid").innerHTML = cells;
}

function selectCalendarDate(dateStr) {
    calendarSelectedDateStr = dateStr;
    renderCalendarGrid();

    const [y, m, d] = dateStr.split('-').map(Number);
    const label = new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    document.getElementById("calendarSelectedDateLabel").textContent = label;

    const interviewsByDate = getInterviewsByDate();
    const dayInterviews = (interviewsByDate[dateStr] || []).slice().sort((a, b) =>
        String(a.interview_time).localeCompare(String(b.interview_time))
    );

    const allSlots = getSlotsForDate(dateStr);
    const bookedTimes = new Set(dayInterviews.map(app => String(app.interview_time).slice(0, 5)));
    // If viewing today, also exclude times that have already passed —
    // an unbooked 9:00 AM slot shouldn't read as "available" at 2:00 PM.
    const now = new Date();
    const todayStr = formatDateStr(now.getFullYear(), now.getMonth(), now.getDate());
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const openSlots = allSlots.filter(slot => {
        if (bookedTimes.has(slot)) return false;
        if (dateStr === todayStr) {
            const [h, m] = slot.split(':').map(Number);
            if (h * 60 + m <= nowMinutes) return false;
        }
        return true;
    });

    const detailEl = document.getElementById("calendarDayDetail");

    if (allSlots.length === 0) {
        detailEl.innerHTML = `<p class="text-sm text-gray-400">Closed on this day.</p>`;
        return;
    }

    let html = '';

    html += `<div>
        <h5 class="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Scheduled (${dayInterviews.length})</h5>`;
    if (dayInterviews.length === 0) {
        html += `<p class="text-sm text-gray-400">No interviews scheduled yet.</p>`;
    } else {
        html += `<div class="space-y-2">` + dayInterviews.map(app => `
            <div onclick="viewApplicationDetails('${app.id}')" class="flex items-center justify-between bg-blue-50 hover:bg-blue-100 transition rounded-lg px-3 py-2 cursor-pointer group" title="View Application Details">
                <div>
                    <span class="text-sm font-semibold text-gray-900 group-hover:text-blue-700 transition block">${escapeHtml(app.applicant_name || 'N/A')}</span>
                    <span class="text-xs text-gray-500">${escapeHtml(app.pet_name || '')}${app.interview_method ? ' · ' + escapeHtml(app.interview_method) : ''}</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-sm font-bold text-blue-600">${formatTimeLabel(app.interview_time)}</span>
                    <i class="fa-solid fa-chevron-right text-xs text-blue-400 group-hover:translate-x-0.5 transition"></i>
                </div>
            </div>
        `).join('') + `</div>`;
    }
    html += `</div>`;

    html += `<div class="mt-4">
        <h5 class="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Still Available (${openSlots.length})</h5>`;
    if (openSlots.length === 0) {
        html += `<p class="text-sm text-gray-400">Fully booked.</p>`;
    } else {
        html += `<div class="flex flex-wrap gap-2">` + openSlots.map(slot => `
            <span class="text-xs font-medium bg-emerald-50 text-emerald-600 px-2.5 py-1.5 rounded-lg">${formatTimeLabel(slot)}</span>
        `).join('') + `</div>`;
    }
    html += `</div>`;

    detailEl.innerHTML = html;
}

function formatTimeLabel(timeStr) {
    const [hStr, mStr] = String(timeStr).split(':');
    const h = parseInt(hStr, 10);
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mStr} ${period}`;
}

const exportBtn = document.getElementById("exportBtn");
const exportDropdown = document.getElementById("exportDropdown");

exportBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    exportDropdown.classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
    if (!exportBtn?.contains(e.target) && !exportDropdown?.contains(e.target)) {
        exportDropdown?.classList.add("hidden");
    }
});

// Modal para sa pagpili ng format (CSV or PDF)
function handleExportChoice(type) {
    exportDropdown?.classList.add("hidden"); // Isara agad ang dropdown

    const exportData = filteredApplications.length > 0 ? filteredApplications : allApplications;

    if (!exportData || exportData.length === 0) {
        Swal.fire({
            icon: 'info',
            title: 'No Data to Export',
            text: 'There are no adoption applications available to export.',
            confirmButtonColor: '#2563EB'
        });
        return;
    }

    if (type === 'csv') {
        exportAdoptionSummaryCSV(exportData);
    } else if (type === 'pdf') {
        exportAdoptionSummaryPDF(exportData);
    }
}

// Variable para i-cache ang organization profile data
let cachedOrgProfile = null;

// Helper Function: Kunin ang Org Profile mula sa API kung wala pa
async function getOrgProfileData() {
    if (cachedOrgProfile) return cachedOrgProfile;
    try {
        const response = await fetch('/api/organization/profile', {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include'
        });
        if (response.ok) {
            cachedOrgProfile = await response.json();
            return cachedOrgProfile;
        }
    } catch (err) {
        console.error("Failed to fetch org profile:", err);
    }
    return { organization_name: "Pawpon Organization Shelter" }; // Fallback
}

// Function 1: Export as CSV
async function exportAdoptionSummaryCSV(data) {
    const orgData = await getOrgProfileData();
    const orgName = orgData.organization_name || "Pawpon Organization Shelter";
    const today = new Date().toLocaleDateString("en-US", { year: 'numeric', month: 'long', day: 'numeric' });
    const currentYear = new Date().getFullYear();

    let csvHeaderMeta = [
        `"Organization Name: ${orgName.replace(/"/g, '""')}"`,
        `"Report Period: ${currentYear}"`,
        `"Generated Date: ${today}"`,
        `""`
    ].join("\n");

    const headers = ["No.", "Applicant Name", "Applicant Email", "Target Pet", "Pet Species", "Gender", "Status", "Applied Date", "Applied Time"];

    // GAMIT ANG (app, index) -> index + 1
    const rows = data.map((app, index) => [
        `"${index + 1}"`, // <--- Kusa na itong magsisimula sa 1
        `"${(app.applicant_name || '').replace(/"/g, '""')}"`,
        `"${(app.applicant_email || '').replace(/"/g, '""')}"`,
        `"${(app.pet_name || '').replace(/"/g, '""')}"`,
        `"${(app.pet_type || '').replace(/"/g, '""')}"`,
        `"${(app.pet_gender || '').replace(/"/g, '""')}"`,
        `"${(app.status || 'Under Review').replace(/"/g, '""')}"`,
        `"${app.applied_date || ''}"`,
        `"${app.applied_time || ''}"`
    ]);

    const csvContent = "\uFEFF" + csvHeaderMeta + "\n" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    
    const fileDate = new Date().toISOString().split("T")[0];
    link.setAttribute("href", url);
    link.setAttribute("download", `Adoption_Summary_${fileDate}.csv`);
    document.body.appendChild(link);
    
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// Function 2: Export as PDF
async function exportAdoptionSummaryPDF(data) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait" });

    // Kunin ang Organization Name mula sa API
    const orgData = await getOrgProfileData();
    const orgName = orgData.organization_name || "Pawpon Organization Shelter";
    
    const today = new Date().toLocaleDateString("en-US", { year: 'numeric', month: 'long', day: 'numeric' });
    const currentYear = new Date().getFullYear();

    // ================= 1. MAIN TITLE =================
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(37, 99, 235);
    doc.text("Adoption Applications Summary Report", 14, 18);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(14, 22, 196, 22);

    // ================= 2. ORGANIZATION DETAILS =================
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(`Organization Name: ${orgName}`, 14, 30);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(60, 60, 60);
    doc.text(`Report Period: ${currentYear}`, 14, 36);
    doc.text(`Generated Date: ${today}`, 14, 42);

    // ================= 3. APPLICATIONS TABLE =================
    // Binago ang "ID" header patungong "#" para mas angkop sa row sequence
    const tableHeaders = [["#", "Applicant Name", "Email", "Target Pet", "Species", "Status", "Applied Date"]];

    // GAMIT ANG (app, index) -> index + 1 para maging 1, 2, 3...
    const tableRows = data.map((app, index) => [
        index + 1, // <--- Kusa na itong magsisimula sa 1 hanggang sa huling record
        app.applicant_name || 'N/A',
        app.applicant_email || 'N/A',
        app.pet_name || 'N/A',
        app.pet_type || 'N/A',
        app.status || 'Under Review',
        `${app.applied_date || ''}`
    ]);

    doc.autoTable({
        head: tableHeaders,
        body: tableRows,
        startY: 48,
        theme: 'grid',
        headStyles: { 
            fillColor: [20, 184, 137], // Teal/Emerald Color (#14b889)
            textColor: [255, 255, 255], 
            fontStyle: 'bold',
            halign: 'center'
        },
        styles: { fontSize: 8.5, cellPadding: 3, halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10 } // Mas makitid na column width para sa number (#)
        },
        alternateRowStyles: { fillColor: [248, 250, 252] }
    });

    const fileDate = new Date().toISOString().split("T")[0];
    doc.save(`Adoption_Summary_${fileDate}.pdf`);
}
