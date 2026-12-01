#![allow(dead_code)]

pub mod component {
    pub trait Component {}
}

pub struct Name;

impl Name {
    pub fn new(_: &str) -> Self {
        Self
    }
}

impl component::Component for Name {}

pub mod relationship {
    pub mod related_methods {
        use crate::system::commands::EntityCommands;
        use std::marker::PhantomData;

        pub struct RelatedSpawnerCommands<R>(PhantomData<R>);

        impl<R> RelatedSpawnerCommands<R> {
            pub fn spawn<B>(&mut self, _: B) -> EntityCommands {
                EntityCommands
            }
        }
    }
}

pub mod hierarchy {
    use crate::relationship::related_methods::RelatedSpawnerCommands;

    pub struct ChildOf;
    pub type ChildSpawnerCommands = RelatedSpawnerCommands<ChildOf>;
}

pub mod system {
    pub mod commands {
        use crate::hierarchy::ChildSpawnerCommands;

        pub struct Commands;
        pub struct EntityCommands;

        impl Commands {
            pub fn spawn<B>(&mut self, _: B) -> EntityCommands {
                EntityCommands
            }
        }

        impl EntityCommands {
            pub fn with_children(
                &mut self,
                _: impl FnOnce(&mut ChildSpawnerCommands),
            ) -> &mut Self {
                self
            }

            pub fn with_child<B>(&mut self, _: B) -> &mut Self {
                self
            }

            pub fn observe(&mut self, _: impl Fn()) -> &mut Self {
                self
            }
        }
    }
}

use hierarchy::ChildSpawnerCommands;
use system::commands::Commands;

fn spawn_menu(mut commands: Commands) {
    commands
        .spawn(Name::new("Pause menu"))
        .with_children(spawn_panel);
    commands.spawn(Name::new("Independent root"));
}

fn spawn_panel(root: &mut ChildSpawnerCommands) {
    root.spawn(Name::new("Pause menu panel"))
        .with_children(|panel| {
            panel
                .spawn(Name::new("Resume button"))
                .observe(|| {})
                .with_child(Name::new("Resume label"));
        });
}
