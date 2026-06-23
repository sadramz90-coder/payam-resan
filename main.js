var chattableLoadingLoop;
var chattable = {
    user: {
        flair: localStorage.flair ? localStorage.flair : null,
        name: localStorage.chatName ? localStorage.chatName : null,
        pub: null
    },
    loaded: false,
    commands: false,
    settings: {
        visible: true,
        theme: false,
        pendingMessages: [],
        initialized: false,
        room: 'public',
        processedMessages: new Set()
    },

    // GunDB instance
    gun: null,
    roomRef: null,

    initialize(parameters) {
        console.log("Initializing Chattable with GunDB...");

        // Use external Gun if available, otherwise assume it will be loaded or try to handle it
        if (typeof Gun === 'undefined') {
            console.error("GunDB is not loaded. Please include <script src='https://cdn.jsdelivr.net/npm/gun/gun.js'></script>");
            return;
        }

        const defaultPeers = [
            "https://shogun-relay.scobrudot.dev/gun",
            "https://sudorecords.scobrudot.dev/gun",
            "https://gun.defucc.me/gun",
            "https://gun.o8.is/gun"
        ];

        let peers = [...defaultPeers];

        if (parameters?.peers) {
            let customPeers = parameters.peers;
            if (typeof customPeers === 'string') {
                try {
                    // Try to parse as JSON array first
                    customPeers = JSON.parse(customPeers);
                } catch (e) {
                    // If not JSON, split by comma
                    customPeers = customPeers.split(',').map(p => p.trim());
                }
            }
            if (Array.isArray(customPeers)) {
                peers = [...new Set([...peers, ...customPeers])];
            }
        }

        console.log("Connecting to GunDB peers:", peers);
        this.gun = Gun({ peers: peers });
        this.settings.room = parameters?.chat || 'public';

        this.connectToRoom(this.settings.room);

        // Simulate "frame" ready for backward compatibility
        this.loaded = true;
        this.settings.initialized = true;

        if (parameters?.theme) {
            this.loadTheme(parameters.theme.toLowerCase());
        }

        // Trigger load handlers
        this.handlers.load.forEach(handler => handler());

        return {
            then: (callback) => {
                if (this.settings.initialized) callback(true);
                else this.on('load', () => callback(true));
            }
        };
    },

    connectToRoom(roomId) {
        if (this.roomRef) {
            this.roomRef.off();
        }
        this.settings.room = roomId;
        this.settings.processedMessages.clear(); // Clear on room change
        this.roomRef = this.gun.get('iframe-chat').get(roomId);

        console.log(`Connected to GunDB room: ${roomId}`);

        // Listen for new messages
        this.roomRef.get('messages').map().on((data, id) => {
            if (this.settings.processedMessages.has(id)) return;
            this.settings.processedMessages.add(id);

            if (data && data.timestamp > (Date.now() - 1000 * 60 * 60)) { // Last hour only
                this.handlers.message.forEach(handler => handler({
                    type: 'message',
                    text: data.text,
                    name: data.name,
                    flair: data.flair,
                    timestamp: data.timestamp,
                    id: id
                }));
            }
        });

        // Listen for new payloads
        this.roomRef.get('payloads').map().on((dataStr, id) => {
            try {
                const data = JSON.parse(dataStr);
                // Assume payloads have a timestamp or just trigger on new ones
                // GunDB 'on' triggers for all existing too, so we might need a way to filter
                // For now, let's just trigger them.
                this.handlers.payload.forEach(handler => handler(data));
            } catch (e) {
                console.error("Failed to parse payload:", dataStr);
            }
        });
    },

    changeRoom(chat_id) {
        this.connectToRoom(chat_id);
    },

    sendMessage(text, name, flair) {
        if (!text || typeof text !== 'string') {
            console.error("Message text is required.");
            return;
        }

        const msgName = name || this.user.name || 'Anonymous';
        const msgFlair = flair || this.user.flair || '';

        this.roomRef.get('messages').set({
            text: text,
            name: msgName,
            flair: msgFlair,
            timestamp: Date.now()
        });
    },

    setName(newName) {
        let q = confirm("This site wants to change your chat handle to \"" + newName + "\". Do you accept?");
        if (q) {
            this.user.name = newName.toString();
            localStorage.chatName = this.user.name;
        }
    },

    setFlair(string) {
        this.user.flair = string.toString();
        localStorage.flair = string;
        console.log(`Flair set to: ${string}`);
    },

    // Handlers
    handlers: {
        message: [],
        payload: [],
        connection: [],
        load: []
    },

    on(event, callback) {
        if (this.handlers[event]) {
            this.handlers[event].push(callback);
        }
    },

    off(event, callback) {
        if (this.handlers[event]) {
            const index = this.handlers[event].indexOf(callback);
            if (index > -1) this.handlers[event].splice(index, 1);
        }
    },

    // Theming (remains largely the same, but applies locally or to a future UI)
    loadTheme(name) {
        console.log(`Loading theme: ${name}`);
        this.settings.theme = name;
        // In a real implementation, this would inject CSS into the page since there's no iframe
    },

    // Legacy/Compatibility methods (no-ops or minimal logic)
    reload() { location.reload(); },
    returnFrame() { return null; }, // No frame in GunDB mode
    minimize() { console.log("Minimize requested"); },
    maximize() { console.log("Maximize requested"); },
    sendPayload(obj) {
        this.roomRef.get('payloads').set(JSON.stringify(obj));
    }
};

window.chattable = chattable;


// Demo Payload for Poking Game/Feature
/*
function poke(name){
    if(name == chattable.user.name){
        alert("You have been Poked!");
    } else {
        alert(name + " got Poked!");
    }
}
chattable.on("payload", function(data){
    switch(data.type){
    case "poke":
        poke(data.value);
        break;
    default: break;
    }
});
chattable.commands = {
   "poke" : function(fullCommand){
      let name = fullCommand.replace(/^\!poke\s/i, "");
      chattable.sendPayload({
        type: "poke",
        value: name
      });
   }
};
*/