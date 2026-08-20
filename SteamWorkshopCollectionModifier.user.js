// ==UserScript==
// @name        Steam Workshop Collection Modifier
// @namespace   Violentmonkey Scripts
// @icon
// @version     1.0.0
//
// @match       https://steamcommunity.com/sharedfiles/managecollection/?id=*
// @grant       none
//
// @author      MrFastZombie
// @description Takes an input list of Workshop IDs and selects them automatically in the Workshop collection manage page.
// ==/UserScript==

(function () {
  const SubscribedItems = document.querySelector("#MySubscribedItems");
  const SortableItems = document.querySelector('#sortable_items');
  const controls = document.querySelector("#mainContents > div.manageCollectionItemsBody > div.collectionAddItemsSection > div.collectionChoiceSectionControls");
  const addAllButton = document.querySelector("#mainContents > div.manageCollectionItemsBody > div.collectionAddItemsSection > div.collectionChoiceSectionControls > div.btnv6_blue_blue_innerfade.btn_small_thin");
  const replaceButton = addAllButton.cloneNode(true);
  const addButton = addAllButton.cloneNode(true);
  const removeButton = addAllButton.cloneNode(true);
  const sessionID = g_sessionID;
  const regex = /(?<=https:\/\/steamcommunity\.com\/sharedfiles\/managecollection\/\?id=)\d*/;
  const collectionID = regex.exec(window.location.href)[0];
  console.log('collectionID: '+collectionID);
  var input;
  var sortableIDs = [];
  var failedIDs = [];
  var removedIDs = [];

  function removeFromArray(arr, value) { //Helper function: Remove an ID from an array.
    if(arr.includes(value)) {
      return arr.filter(a => a !== value);
    }
    return arr;
  }

  function isAdded(id) { //Used to check if a mod is already added to the collection.
    if(sortableIDs.includes(id)) return true;
    return false;
  }

  function addByID(id) {
    $J.post('https://steamcommunity.com/sharedfiles/addchild', {id: collectionID, childid: id, sessionid: sessionID})
      .done(function( result ) {
        if(result.success = 1 ) { //borrowing a bunch of code from VALVe here.
          var elContainer = $J( result.fileType == 2 ? '#sortable_child_collections' : '#sortable_items' );
          elContainer.append( result.html );

          if ( result.fileType == 2 )
			    {
				    Sortable.create( 'sortable_child_collections', { tag: 'div', overlap: 'horizontal', constraint: false, onUpdate: OnChildCollectionsReorder } );
			    }
			    else
			    {
				    Sortable.create( 'sortable_items', { tag: 'div', overlap: 'horizontal',	constraint: false, onUpdate: OnChildItemsReorder } );
			    }

          var listItems = [ "choice_MyItems_" + id, "choice_MyFavoriteItems_" + id, "choice_MySubscribedItems_" + id ];
			    for ( var i = 0; i < listItems.length; ++i )
			    {
				    var listElem = $( listItems[i] );
				    if ( listElem )
				    {
					    listElem.addClassName( "inCollection" );
				    }
			    }
          if(isAdded(id) == false) sortableIDs.push(id);
          removedIDs = removeFromArray(removedIDs, id);
        } else {
          failedIDs.push(id);
          console.log('Couldn\'t add '+id+'!');
        }
    });
  }

  function removeByID(id) { //Remove a mod by its ID.
    RemoveChildFromCollection(id);
    console.log("removed "+id);
    removedIDs.push(id);

    if(isAdded(id)) {
      sortableIDs = removeFromArray(sortableIDs, id);
      console.log("New sortableIDs: " + sortableIDs.join(','));
    }
  }

  // BUTTON MODIFICATION

  replaceButton.removeAttribute('onclick');
  replaceButton.textContent = 'List Replace';
  replaceButton.style['pointer-events'] = "none";
  replaceButton.style['background'] = "gray";
  replaceButton.style['padding-left'] = "3px";
  replaceButton.style['padding-right'] = "3px";

  addButton.removeAttribute('onclick');
  addButton.textContent = 'List Add';
  addButton.style['pointer-events'] = "none";
  addButton.style['background'] = "gray";
  addButton.style['padding-left'] = "3px";
  addButton.style['padding-right'] = "3px";

  removeButton.removeAttribute('onclick');
  removeButton.textContent = 'List Remove';
  removeButton.style['pointer-events'] = "none";
  removeButton.style['background'] = "gray";
  removeButton.style['padding-left'] = "3px";
  removeButton.style['padding-right'] = "3px";

  // BUTTON FUNCTIONS

  replaceButton.onclick = function() {
    var inputText = window.prompt("Input comma seperated list of Workshop IDs.", "");
    input = inputText.replaceAll(" ", "").split(",");

    for(const id of sortableIDs) { //Remove excluded IDs.
      if(input.includes(id) == false) {
        removeByID(id);
      }
    }

    for(const id of input) {
      if(id != '') {
        if(isAdded(id)) {
          console.log('ID: '+id+' is added!');
        } else {
          addByID(id);
        }
      }
    }
  };

  addButton.onclick = function() {
    var inputText = window.prompt("Input comma seperated list of Workshop IDs.", "");
    input = inputText.replaceAll(" ", "").split(",");

    for(const id of input) {
      if(id != '') {
        if(isAdded(id) == false) {
          addByID(id);
        }
      }
    }
  };

  removeButton.onclick = function() {
    var inputText = window.prompt("Input comma seperated list of Workshop IDs.", "");
    input = inputText.replaceAll(" ", "").split(",");

    for(const id of input) {
      if(id != '') {
        if(isAdded(id) == true) {
          removeByID(id);
        }
      }
    }
  };

  controls.append(replaceButton);
  controls.append(addButton);
  controls.append(removeButton);

  function onTimeout() { //Collect the list of added mods and enable the buttons when ready.
    var i = 0
    for(const element of SortableItems.childNodes) {
      try {
        if(element.dataset !== undefined) {
          sortableIDs.push(element.dataset.publishedfileid);
        }

        replaceButton.style['pointer-events'] = "auto";
        replaceButton.style['background'] = "";
        addButton.style['pointer-events'] = "auto";
        addButton.style['background'] = "";
        removeButton.style['pointer-events'] = "auto";
        removeButton.style['background'] = "";
      } catch (error) {
        console.log(error);
      }
    };
    //console.log("Sortable: "+sortableIDs.join(", "));
  }

  setTimeout(onTimeout, 500);

})();
