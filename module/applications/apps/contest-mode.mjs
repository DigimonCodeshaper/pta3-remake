import PtaApplication from "../app.mjs";
import { PTA } from "../../helpers/config.mjs";

export default class ContestMode extends PtaApplication {
    static activeApp = null;

    static DEFAULT_OPTIONS = {
        id: "contest-mode",
        tag: "div",
        classes: ["pta", "pta-contest-mode"],
        window: {
            title: "Modo Concurso",
            resizable: true,
            minimizable: true,
            width: 800,
            height: 600
        },
        actions: {}
    }

    static PARTS = {
        main: { template: PTA.templates.app.contestMode },
    }

    constructor() {
        super();
        this.#initializeSocketListeners();
    }

    #initializeSocketListeners() {
        if (pta.socket) {
            pta.socket.registerEvent("CONTEST_UPDATE", async () => {
                if (ContestMode.activeApp?.rendered) {
                    ContestMode.activeApp.#renderContent();
                }
            });

            pta.socket.registerEvent("CONTEST_OPEN", async () => {
                ContestMode.open();
            });
        }
    }

    static open() {
        if (!ContestMode.activeApp) {
            ContestMode.activeApp = new ContestMode();
        }
        if (!ContestMode.activeApp.rendered) {
            ContestMode.activeApp.render({ force: true });
        }
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        this.#renderContent();
        this.#setupEventListeners();
        this._setupDragAndDrop();

        if (game.user.isGM && pta.socket) {
            await pta.socket.broadcast({
                type: "CONTEST_OPEN"
            });
        }
    }

    #getContestData() {
        try {
            const stored = game.settings.get(game.system.id, "contestData");
            return stored || {
                stars: 0,
                participants: [],
                history: []
            };
        } catch (e) {
            return {
                stars: 0,
                participants: [],
                history: []
            };
        }
    }

    async #setContestData(data) {
        await game.settings.set(game.system.id, "contestData", data);
        if (pta.socket) {
            await pta.socket.broadcast({
                type: "CONTEST_UPDATE"
            });
        }
        this.#renderContent();
    }

    #renderContent() {
        const data = this.#getContestData();

        // Render Stars
        const starsContainer = this.element.querySelector("#contest-stars");
        if (starsContainer) {
            starsContainer.innerHTML = "";
            for (let i = 0; i < 3; i++) {
                const star = document.createElement("i");
                star.className = `fa-star contest-star ${i < data.stars ? "fas" : "far"}`;
                star.dataset.star = i;
                star.style.fontSize = "6rem";
                star.style.cursor = "pointer";
                star.style.transition = "all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)";
                starsContainer.appendChild(star);
            }
        }

        // Render Participants
        const participantsContainer = this.element.querySelector("#contest-participants");
        if (participantsContainer) {
            participantsContainer.innerHTML = "";
            if (data.participants.length === 0) {
                const placeholder = document.createElement("div");
                placeholder.className = "drop-placeholder";
                placeholder.innerHTML = `
                    <i class="fas fa-hand-pointer" style="font-size: 3rem; color: rgba(100, 180, 255, 0.7);"></i>
                    <p>Arraste atores aqui para adicionar participantes!</p>
                `;
                placeholder.style.cssText = `
                    grid-column: 1 / -1;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 1rem;
                    padding: 3rem;
                    border: 3px dashed rgba(100, 180, 255, 0.4);
                    border-radius: 12px;
                    color: rgba(255, 255, 255, 0.7);
                    font-family: 'Poppins', sans-serif;
                    font-size: 1.1rem;
                    background: rgba(0,0,0,0.2);
                `;
                participantsContainer.appendChild(placeholder);
            } else {
                data.participants.forEach(participant => {
                    const card = document.createElement("div");
                    card.className = "participant-card";
                    card.innerHTML = `
                        <img src="${participant.img}" alt="${participant.name}" class="participant-token">
                        <h4>${participant.name}</h4>
                        <div class="participant-score">
                            <input type="number" data-actor-id="${participant.actorId}" value="${participant.score}">
                            <button data-action="updateScore" data-actor-id="${participant.actorId}">Atualizar</button>
                        </div>
                        <div class="participant-controls">
                            <button data-action="addPoints" data-actor-id="${participant.actorId}">+ Pontos</button>
                            <button data-action="removePoints" data-actor-id="${participant.actorId}">- Pontos</button>
                            ${game.user.isGM ? `<button data-action="removeParticipant" data-actor-id="${participant.actorId}">Remover</button>` : ""}
                        </div>
                    `;
                    participantsContainer.appendChild(card);
                });
            }
        }

        // Re-setup event listeners after rendering
        this.#setupEventListeners();
    }

    #setupEventListeners() {
        // Stars
        this.element.querySelectorAll(".contest-star").forEach(el => {
            el.addEventListener("click", (event) => this.#onToggleStar(event));
        });

        // Participant controls
        this.element.querySelectorAll("[data-action=\"removeParticipant\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onRemoveParticipant(event));
        });

        this.element.querySelectorAll("[data-action=\"updateScore\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onUpdateScore(event));
        });

        this.element.querySelectorAll("[data-action=\"addPoints\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onAddPoints(event));
        });

        this.element.querySelectorAll("[data-action=\"removePoints\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onRemovePoints(event));
        });

        this.element.querySelectorAll("[data-action=\"showHistory\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onShowHistory(event));
        });

        this.element.querySelectorAll("[data-action=\"clearContest\"]").forEach(el => {
            el.addEventListener("click", (event) => this.#onClearContest(event));
        });
    }

    _setupDragAndDrop() {
        const dd = new foundry.applications.ux.DragDrop({
            dragSelector: "[data-item-uuid], [data-actor-uuid]",
            dropSelector: "#contest-participants",
            permissions: {
                dragstart: () => true,
                drop: () => true
            },
            callbacks: {
                drop: this._onDrop.bind(this)
            }
        });
        dd.bind(this.element);
    }

    async _onDrop(event) {
        event.preventDefault();
        event.stopPropagation();
        const data = foundry.applications.ux.TextEditor.getDragEventData(event);
        if (data.type === "Actor") {
            const actor = await Actor.implementation.fromDropData(data);
            if (actor) {
                const currentData = this.#getContestData();
                const existing = currentData.participants.find(p => p.actorId === actor.id);
                if (!existing) {
                    currentData.participants.push({
                        actorId: actor.id,
                        name: actor.name,
                        img: actor.img,
                        score: 0
                    });
                    await this.#setContestData(currentData);
                }
            }
        }
    }

    _canDragDrop(selector) {
        return true;
    }

    async #onToggleStar(event) {
        event.preventDefault();
        event.stopPropagation();
        const starIndex = parseInt(event.currentTarget.dataset.star);
        const currentData = this.#getContestData();
        if (currentData.stars === starIndex + 1) {
            currentData.stars = starIndex;
        } else {
            currentData.stars = starIndex + 1;
        }
        await this.#setContestData(currentData);
    }

    async #onRemoveParticipant(event) {
        event.preventDefault();
        event.stopPropagation();
        const actorId = event.currentTarget.dataset.actorId;
        const currentData = this.#getContestData();
        currentData.participants = currentData.participants.filter(p => p.actorId !== actorId);
        await this.#setContestData(currentData);
    }

    async #onUpdateScore(event) {
        event.preventDefault();
        event.stopPropagation();
        const actorId = event.currentTarget.dataset.actorId;
        const input = this.element.querySelector(`input[data-actor-id="${actorId}"]`);
        if (input) {
            const score = parseInt(input.value) || 0;
            const currentData = this.#getContestData();
            const participant = currentData.participants.find(p => p.actorId === actorId);
            if (participant) {
                participant.score = score;
                await this.#setContestData(currentData);
            }
        }
    }

    async #onAddPoints(event) {
        event.preventDefault();
        event.stopPropagation();
        const actorId = event.currentTarget.dataset.actorId;
        const participant = this.#getContestData().participants.find(p => p.actorId === actorId);
        if (!participant) return;

        const points = prompt("Adicionar quantos pontos?", "1");
        if (!points) return;
        const numPoints = parseInt(points);
        if (isNaN(numPoints)) return;

        const reason = prompt("Motivo?", "");

        const currentData = this.#getContestData();
        const p = currentData.participants.find(p => p.actorId === actorId);
        if (p) {
            p.score += numPoints;
            currentData.history.push({
                type: "add",
                actorId,
                actorName: p.name,
                points: numPoints,
                reason,
                timestamp: Date.now(),
                userId: game.user.id,
                userName: game.user.name
            });
            await this.#setContestData(currentData);
        }
    }

    async #onRemovePoints(event) {
        event.preventDefault();
        event.stopPropagation();
        const actorId = event.currentTarget.dataset.actorId;
        const participant = this.#getContestData().participants.find(p => p.actorId === actorId);
        if (!participant) return;

        const points = prompt("Remover quantos pontos?", "1");
        if (!points) return;
        const numPoints = parseInt(points);
        if (isNaN(numPoints)) return;

        const reason = prompt("Motivo?", "");

        const currentData = this.#getContestData();
        const p = currentData.participants.find(p => p.actorId === actorId);
        if (p) {
            p.score = Math.max(0, p.score - numPoints);
            currentData.history.push({
                type: "remove",
                actorId,
                actorName: p.name,
                points: numPoints,
                reason,
                timestamp: Date.now(),
                userId: game.user.id,
                userName: game.user.name
            });
            await this.#setContestData(currentData);
        }
    }

    #onShowHistory(event) {
        event.preventDefault();
        event.stopPropagation();
        const history = this.#getContestData().history;
        let content = "<h2>Histórico de Pontos</h2>";
        if (history.length === 0) {
            content += "<p>Nenhum registro.</p>";
        } else {
            content += "<ul style=\"list-style: none; padding: 0;\">";
            history.slice().reverse().forEach(entry => {
                const date = new Date(entry.timestamp).toLocaleString("pt-BR");
                const color = entry.type === "add" ? "#2ecc71" : "#e74c3c";
                content += `<li style="margin-bottom: 0.5rem; padding: 0.5rem; border-left: 3px solid ${color}; background: rgba(0,0,0,0.2); border-radius: 4px;"><strong>${date}</strong> - ${entry.userName}: ${entry.type === "add" ? "+" : "-"}${entry.points} para ${entry.actorName}${entry.reason ? ` - ${entry.reason}` : ""}</li>`;
            });
            content += "</ul>";
        }
        const dialog = new Dialog({
            title: "Histórico",
            content,
            buttons: {
                ok: {
                    label: "Fechar",
                    callback: () => {}
                }
            },
            default: "ok"
        });
        dialog.render(true);
    }

    async #onClearContest(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!game.user.isGM) return;
        const confirmed = confirm("Tem certeza que deseja limpar todos os dados do concurso?");
        if (confirmed) {
            await this.#setContestData({
                stars: 0,
                participants: [],
                history: []
            });
        }
    }
}